from datetime import date
from typing import Annotated, Literal

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field, model_validator

from app.llm import LLMError, complete_structured
from app.mnda import MndaFields, MndaTurn, build_messages

router = APIRouter()

# Far above what a real agreement needs; this only bounds the cost of a request.
MAX_FORM_LENGTH = 50_000


class ChatMessage(BaseModel):
    # Without "system", as the instructions are ours.
    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=10_000)


class ChatRequest(BaseModel):
    messages: list[ChatMessage] = Field(min_length=1, max_length=30)
    form: MndaFields
    errors: list[Annotated[str, Field(max_length=300)]] = Field(max_length=30)
    """What the app found missing or invalid in the form."""
    today: date
    """The user's local date."""

    @model_validator(mode="after")
    def check_form_length(self) -> "ChatRequest":
        if len(self.form.model_dump_json()) > MAX_FORM_LENGTH:
            raise ValueError("The form is too long")
        return self


@router.post("/chat", response_model_exclude_none=True)
def chat(body: ChatRequest, request: Request) -> MndaTurn:
    """Answers the user's latest message. Nothing is stored: the client sends the whole state."""
    api_key = request.app.state.settings.openrouter_api_key
    if not api_key:
        raise HTTPException(status_code=503, detail="The AI assistant is not configured")
    history = [message.model_dump() for message in body.messages]
    try:
        return complete_structured(
            api_key, build_messages(history, body.form, body.errors, body.today), MndaTurn
        )
    except LLMError:
        raise HTTPException(status_code=502, detail="The AI assistant could not reply")
