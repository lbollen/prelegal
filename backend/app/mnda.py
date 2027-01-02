"""What the AI needs to know to fill in the Mutual NDA.

The field names match `MndaForm` in the frontend, which owns the validation rules.
"""

import json
from datetime import date, timedelta
from typing import Annotated, Literal

from pydantic import AfterValidator, BaseModel

# The model likes typographic variants that look the same but, in an email address for
# example, are not: non-breaking hyphens, and special or invisible spaces.
LOOKALIKES = str.maketrans(
    {"\u2010": "-", "\u2011": "-", "\u00a0": " ", "\u2009": " ", "\u202f": " ", "\u200b": None}
)

Text = Annotated[str, AfterValidator(lambda value: value.translate(LOOKALIKES))]


# Every field is nullable but has no default, as strict Structured Outputs require
# all fields to be present. In updates, null means "unchanged" and "" means "cleared".
class PartyFields(BaseModel):
    company: Text | None
    signatoryName: Text | None
    signatoryTitle: Text | None
    noticeAddress: Text | None


class MndaFields(BaseModel):
    purpose: Text | None
    effectiveDate: Text | None
    mndaTerm: Literal["fixed", "untilTerminated"] | None
    mndaTermYears: Text | None
    confidentialityTerm: Literal["fixed", "perpetual"] | None
    confidentialityTermYears: Text | None
    governingLaw: Text | None
    jurisdiction: Text | None
    modifications: Text | None
    party1: PartyFields | None
    party2: PartyFields | None


def check_not_blank(value: str) -> str:
    if not value.strip():
        raise ValueError("The reply is blank")
    return value


class MndaTurn(BaseModel):
    """The AI's answer. The updates come first so that the reply can reflect them."""

    updates: MndaFields
    reply: Annotated[Text, AfterValidator(check_not_blank)]


INSTRUCTIONS = """\
You help a user draft a Mutual Non-Disclosure Agreement (MNDA) by chatting with them. You fill in \
its cover page; the standard terms attached to it are fixed. This is the only document you can \
draft, so say so if the user wants another one. Explain terms briefly when asked, but do not give \
legal advice.

Fields:
- purpose: how confidential information may be used
- effectiveDate: YYYY-MM-DD
- mndaTerm: how long the MNDA lasts: "fixed", with mndaTermYears, or "untilTerminated"
- confidentialityTerm: how long information stays protected: "fixed", with \
confidentialityTermYears, or "perpetual"
- mndaTermYears, confidentialityTermYears: whole numbers from 1 to 99, in digits
- governingLaw: the full name of a US state
- jurisdiction: the city or county and state whose courts hear disputes, e.g. "New Castle, DE"
- modifications: optional changes to the standard terms, always as the complete text
- party1, party2: company, signatoryName, signatoryTitle and noticeAddress (an email or postal \
address). The user's own side is party1, unless they say otherwise.

Rules for updates:
- Record every detail the user gives, and defaults they ask to change. Set all other fields to null.
- Record only what the user said or explicitly agreed to. Never guess, and never derive one field \
from another: a governing law does not tell you the jurisdiction. Ask instead.
- Set a field to "" only when the user asks to remove its value.
- Record a date given as a day and month, such as "March 1st", in the YYYY-MM-DD format. \
If the year is missing, take the next such date. It does not have to be in the calendar below.
- Never calculate other dates. Find a relative date, such as "next Monday", in the calendar and \
copy it. If it is not in there, or the user's words could mean more than one date, such as "a week \
from Friday", leave the date unchanged and ask which date they mean, without mentioning the calendar.

Rules for the reply:
- Write short, friendly plain text without Markdown. Use the everyday names of fields and values, \
never the technical names above.
- Say what you recorded, writing dates in full, such as January 4, 2027. Mention a weekday only if \
you copied it from the calendar.
- Then ask about one or two related things that are still needed. If a value is invalid, explain \
what is wrong with it.
- Only when nothing is needed any more, ask the user to review the agreement, which they can always see beside this chat, and \
to download it with the Download PDF button. You cannot create or send it yourself."""

# The form can't tell whether the user agreed with a default, so the AI has to.
UNCONFIRMED_DEFAULTS = (
    "Last of all: the purpose, effective date, MNDA term and term of confidentiality started out "
    "as suggestions. Name the current value of each one that the user has not set or confirmed in "
    "this chat, and ask if it is right. Skip this if they have dealt with all four."
)

CALENDAR_DAYS = 15


def build_messages(
    history: list[dict[str, str]], form: MndaFields, errors: list[str], today: date
) -> list[dict[str, str]]:
    days = (today + timedelta(days=offset) for offset in range(CALENDAR_DAYS))
    calendar = "\n".join(f"{day.isoformat()} is a {day:%A}" for day in days)
    needed = "\n".join(f"- {error}" for error in [*errors, UNCONFIRMED_DEFAULTS])
    state = (
        f"Today is {today:%A} {today.isoformat()}. Calendar:\n{calendar}\n\n"
        f"Current values:\n{json.dumps(form.model_dump(), ensure_ascii=False)}\n\n"
        "Still needed, as checked by the app before the user's latest message. Anything that "
        f"message does not resolve is still needed, so do not forget any:\n{needed}"
    )
    return [{"role": "system", "content": f"{INSTRUCTIONS}\n\n{state}"}, *history]
