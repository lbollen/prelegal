from datetime import date
from typing import Annotated, Any, Literal

from fastapi import APIRouter, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from pydantic import BaseModel, Field, ValidationError, model_validator

from app.documents import selection_model, turn_model
from app.llm import LLMError, complete_structured
from app.prompts import build_drafting_messages, build_selection_messages

router = APIRouter()

# Far above what a real agreement needs; this only bounds the cost of a request.
MAX_VALUES_LENGTH = 50_000


class ChatMessage(BaseModel):
    # Without "system", as the instructions are ours.
    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=10_000)


class Draft(BaseModel):
    """The document that the user is working on."""

    document: str
    values: dict[str, Any]
    errors: list[Annotated[str, Field(max_length=300)]] = Field(max_length=60)
    """What the app found missing or invalid in the values."""

    @model_validator(mode="after")
    def check_length(self) -> "Draft":
        if len(self.model_dump_json(include={"values"})) > MAX_VALUES_LENGTH:
            raise ValueError("The values are too long")
        return self


class ChatRequest(BaseModel):
    messages: list[ChatMessage] = Field(min_length=1, max_length=30)
    draft: Draft | None
    """None while the user has not chosen a document."""
    today: date
    """The user's local date."""


@router.post("/chat")
def chat(body: ChatRequest, request: Request) -> dict[str, Any]:
    """Answers the user's latest message. Nothing is stored: the client sends the whole state.

    Returns a `reply`, the `updates` to the draft's values and, when the user chose or switched
    to another document, its id as `document`.
    """
    documents = request.app.state.documents
    history = [message.model_dump() for message in body.messages]
    if body.draft is None:
        messages = build_selection_messages(history, documents)
        response_model = selection_model(tuple(documents))
    else:
        document = documents.get(body.draft.document)
        if document is None:
            raise HTTPException(status_code=422, detail="Unknown document")
        try:
            values = document.values_model.model_validate(body.draft.values)
        except ValidationError as error:
            raise RequestValidationError(error.errors())
        messages = build_drafting_messages(
            history, documents, document, values, body.draft.errors, body.today
        )
        response_model = turn_model(document, tuple(documents))

    api_key = request.app.state.settings.openrouter_api_key
    if not api_key:
        raise HTTPException(status_code=503, detail="The AI assistant is not configured")
    try:
        answer = complete_structured(api_key, messages, response_model)
    except LLMError:
        raise HTTPException(status_code=502, detail="The AI assistant could not reply")
    return answer.model_dump(exclude_none=True)
