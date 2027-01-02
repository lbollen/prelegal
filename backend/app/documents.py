"""The documents that can be drafted, as defined in the repo's documents directory.

Each definition is shared with the frontend, which owns the validation rules and the
cover page. The backend only uses what the AI needs to know.
"""

import json
from dataclasses import dataclass
from functools import cached_property
from pathlib import Path
from typing import Annotated, Any, Literal

from pydantic import AfterValidator, BaseModel, ConfigDict, create_model
from pydantic import Field as PydanticField

# The model likes typographic variants that look the same but, in an email address for
# example, are not: non-breaking hyphens, and special or invisible spaces.
LOOKALIKES = str.maketrans(
    {"\u2010": "-", "\u2011": "-", "\u00a0": " ", "\u2009": " ", "\u202f": " ", "\u200b": None}
)

Text = Annotated[str, AfterValidator(lambda value: value.translate(LOOKALIKES))]


def check_not_blank(value: str) -> str:
    if not value.strip():
        raise ValueError("The reply is blank")
    return value


Reply = Annotated[Text, AfterValidator(check_not_blank)]


class Option(BaseModel):
    value: str
    text: str


class Condition(BaseModel):
    """Another field that must be filled in or, with `is`, have a certain value."""

    field: str
    is_: str | None = PydanticField(default=None, alias="is")


class Field(BaseModel):
    key: str
    label: str
    guide: str
    type: Literal["text", "date", "years", "choice", "usState"] = "text"
    optional: bool = False
    when: Condition | None = None
    default: str | None = None
    options: list[Option] = []


class Definition(BaseModel):
    template: str
    parties: tuple[str, str]
    fields: list[Field]
    notes: str | None = None


# In everything the AI returns, all fields are nullable but have no default, as strict
# Structured Outputs require every field to be present. In updates, null means
# "unchanged" and "" means "cleared".
class StrictModel(BaseModel):
    model_config = ConfigDict(extra="forbid")


class PartyDetails(StrictModel):
    company: Text | None
    signatoryName: Text | None
    signatoryTitle: Text | None
    noticeAddress: Text | None


def field_type(field: Field) -> Any:
    if field.type == "choice":
        return Literal[tuple(option.value for option in field.options)] | None
    return Text | None


@dataclass(frozen=True)
class Document:
    id: str
    name: str
    description: str
    definition: Definition

    @cached_property
    def values_model(self) -> type[BaseModel]:
        """The document's values, or the changes to them.

        The groups can't be null: the AI then tends to overlook the companies.
        """
        fields = {field.key: (field_type(field), ...) for field in self.definition.fields}
        return create_model(
            "Values",
            __base__=StrictModel,
            fields=(create_model("Fields", __base__=StrictModel, **fields), ...),
            party1=(PartyDetails, ...),
            party2=(PartyDetails, ...),
        )


def load_documents(root: Path) -> dict[str, Document]:
    """Reads catalog.json and the definitions, so that a mistake in them stops the app."""
    catalog = {entry["filename"]: entry for entry in json.loads((root / "catalog.json").read_text())}
    documents = {}
    for path in sorted((root / "documents").glob("*.json")):
        definition = Definition.model_validate_json(path.read_text())
        entry = catalog[definition.template]
        documents[path.stem] = Document(path.stem, entry["name"], entry["description"], definition)
    return documents


DocumentIds = tuple[str, ...]


def selection_model(ids: DocumentIds) -> type[BaseModel]:
    """The AI's answer while no document has been chosen."""
    return create_model(
        "Selection", __base__=StrictModel, document=(Literal[ids] | None, ...), reply=(Reply, ...)
    )


def turn_model(document: Document, ids: DocumentIds) -> type[BaseModel]:
    """The AI's answer while drafting. The reply comes last so that it can reflect the rest."""
    others = tuple(other for other in ids if other != document.id)
    return create_model(
        "Turn",
        __base__=StrictModel,
        updates=(document.values_model, ...),
        document=(Literal[others] | None, ...),
        reply=(Reply, ...),
    )
