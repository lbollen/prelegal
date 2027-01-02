"""The instructions and current state that the AI gets with every message."""

import json
from collections.abc import Iterable
from datetime import date, timedelta

from pydantic import BaseModel

from app.documents import Document, Field

ROLE = """\
You are the assistant of Prelegal, where users draft a legal agreement by chatting with you. \
Explain terms briefly when asked, but do not give legal advice. Write short, friendly plain text \
without Markdown."""

SELECTION = """\
No document has been chosen yet. Find out what the user needs and help them choose:
- If it is clear which document they want, set document to its id.
- If several could fit, leave document null and ask one short question that settles it.
- If they want something that is not in the list, leave document null. Say plainly that you can't \
generate it. Then always offer the closest document in the list, even if it only fits part of the \
need: say what it does cover and how it differs, and ask if they want it. For example, for an \
employment contract, offer the Professional Services Agreement, which covers hiring an independent \
contractor but not an employee. Set document only after they agree. Only if the request has nothing \
to do with business, such as a will, say that nothing comes close and what you can help with.
When you set document, the app asks you to reply again with its details, so keep the reply short."""

SWITCHING = """\
If the user wants to draft one of these other documents instead, set document to its id. Otherwise \
set it to null. If they ask for a document that is neither this one nor in the list, leave it null, \
say that you can't generate it, and offer the closest one. Switch only after they agree."""

DRAFTING = """\
Rules for updates:
- Record every detail the user gives, and defaults they ask to change. Also record details from \
their earlier messages that are missing from the current values. Set everything else to null.
- Record only what the user said or explicitly agreed to. Never guess, and never derive one field \
from another: a governing law does not tell you which courts are chosen. Ask instead.
- Set a field to "" only when the user asks to remove its value. If they do not want an optional \
value, leave it null: the app then shows "None".
- If the user replaces a company with a different one, set its signatoryName, signatoryTitle and \
noticeAddress to "", unless they give new ones, and ask for them. Keep them if the user only \
corrects the company's name, or if the details move along to the other role.
- Record dates as YYYY-MM-DD in fields of the type date.
- Record a date given as a day and month, such as "March 1st", as it is. If the year is missing, \
take the next such date. It does not have to be in the calendar below.
- Never calculate other dates. Find a relative date, such as "next Monday", in the calendar and \
copy it. If it is not in there, or the user's words could mean more than one date, such as "a week \
from Friday", leave the date unchanged and ask which date they mean, without mentioning the calendar.

Rules for the reply:
- Use the everyday names of fields and values, never their keys or ids.
- Say what you recorded, writing dates in full, such as January 4, 2027. Mention a weekday only if \
you copied it from the calendar.
- Then guide the user to the next step: ask about one or two related things that are still needed, \
with a short explanation or example if they are not obvious. Do not list everything that is still \
needed, as the app already shows that list. If a value is invalid, explain what is wrong with it.
- Make sure you know which company has which role. If the current values already name companies and \
the user has not confirmed their roles in this document, say who has which role and ask if it is right.
- Only when nothing is needed any more, ask the user to review the agreement, which they can always \
see on this page, and to download it with the Download PDF button. You cannot create or send it \
yourself."""

CALENDAR_DAYS = 15


def list_documents(documents: Iterable[Document]) -> str:
    return "\n".join(f"- {item.id}: {item.name}. {item.description}" for item in documents)


def describe_field(field: Field, labels: dict[str, str]) -> str:
    notes = []
    if field.type == "date":
        notes.append("type: date")
    if field.type == "years":
        notes.append("a whole number from 1 to 99, in digits")
    if field.type == "usState":
        notes.append("the full name of a US state")
    notes += [f'"{option.value}" means: {option.text}' for option in field.options]
    if field.when:
        value = f'"{field.when.is_}"' if field.when.is_ else "filled in"
        notes.append(f"only applies when {labels[field.when.field]} is {value}")
    if field.optional:
        notes.append("optional")
    return f"- {field.key} ({field.label}): {'. '.join([field.guide, *notes])}"


def build_selection_messages(
    history: list[dict[str, str]], documents: dict[str, Document]
) -> list[dict[str, str]]:
    content = f"{ROLE}\n\n{SELECTION}\n\nDocuments:\n{list_documents(documents.values())}"
    return [{"role": "system", "content": content}, *history]


def build_drafting_messages(
    history: list[dict[str, str]],
    documents: dict[str, Document],
    document: Document,
    values: BaseModel,
    errors: list[str],
    today: date,
) -> list[dict[str, str]]:
    definition = document.definition
    labels = {field.key: field.label for field in definition.fields}
    fields = "\n".join(describe_field(field, labels) for field in definition.fields)
    optional = [field.label for field in definition.fields if field.optional]
    defaults = [field.label for field in definition.fields if field.default and field.type != "years"]
    days = (today + timedelta(days=offset) for offset in range(CALENDAR_DAYS))
    calendar = "\n".join(f"{day.isoformat()} is a {day:%A}" for day in days)

    needed = [*errors]
    if defaults:
        # The values can't show whether the user agreed with a default, so the AI has to tell.
        needed.append(
            f"Before finishing: {', '.join(defaults)} started out as suggestions. Name the current "
            "value of each one that the user has not set or confirmed in this chat, and ask if it "
            "is right."
        )
    needed.append(
        f'Last of all: these are optional and say "None" unless they are set: {", ".join(optional)}. '
        "Name the ones that could matter to this user and ask, once, if they want to add any."
    )

    sections = [
        ROLE,
        f"The user has chosen to draft this document: {document.name}. {document.description} You fill "
        "in its cover page; the standard terms attached to it are fixed.",
        *([definition.notes] if definition.notes else []),
        f"Fields:\n{fields}\n"
        f"- party1 is the {definition.parties[0]} and party2 is the {definition.parties[1]}, each "
        "with company, signatoryName, signatoryTitle and noticeAddress (an email or postal address)",
        DRAFTING,
        f"{SWITCHING}\n"
        + list_documents(other for other in documents.values() if other.id != document.id),
        f"Today is {today:%A} {today.isoformat()}. Calendar:\n{calendar}",
        f"Current values:\n{json.dumps(values.model_dump(), ensure_ascii=False)}",
        "Still needed, as checked by the app before the user's latest message. Anything that message "
        "does not resolve is still needed, so do not forget any:\n"
        + "\n".join(f"- {item}" for item in needed),
    ]
    return [{"role": "system", "content": "\n\n".join(sections)}, *history]
