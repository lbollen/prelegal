import logging
import os

from pydantic import BaseModel

# Set before importing litellm, which would otherwise load the repo's .env file
# by itself and download a model price list.
os.environ["LITELLM_MODE"] = "PRODUCTION"
os.environ["LITELLM_LOCAL_MODEL_COST_MAP"] = "True"

from litellm import completion  # noqa: E402

logger = logging.getLogger(__name__)

MODEL = "openrouter/openai/gpt-oss-120b"
EXTRA_BODY = {"provider": {"order": ["cerebras"]}}
TIMEOUT_SECONDS = 20
# Answers take a few hundred tokens. OpenRouter reserves credit for the maximum, so
# without a limit it refuses requests long before the credit runs out.
MAX_TOKENS = 4000


class LLMError(Exception):
    """The model could not be reached, or gave an unusable answer."""


def complete_structured[T: BaseModel](
    api_key: str, messages: list[dict[str, str]], response_model: type[T]
) -> T:
    """Returns the model's next message, parsed as `response_model`."""
    try:
        response = completion(
            model=MODEL,
            messages=messages,
            response_format=response_model,
            reasoning_effort="low",
            extra_body=EXTRA_BODY,
            api_key=api_key,
            timeout=TIMEOUT_SECONDS,
            max_tokens=MAX_TOKENS,
            num_retries=0,
        )
        return response_model.model_validate_json(response.choices[0].message.content or "")
    except Exception as error:
        # Not the message, which can quote what the user wrote. The status is the provider's,
        # e.g. 401 for an invalid key or 402 for too little credit.
        status = getattr(error, "status_code", None)
        logger.error("LLM call failed: %s (status %s)", type(error).__name__, status)
        raise LLMError from None
