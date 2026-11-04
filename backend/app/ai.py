import os

from openai import OpenAI
from pydantic import BaseModel

MODEL = "openai/gpt-oss-120b"


def client() -> OpenAI:
    return OpenAI(
        base_url="https://openrouter.ai/api/v1",
        api_key=os.environ["OPENROUTER_API_KEY"],
    )


def ask(messages: list[dict]) -> str:
    response = client().chat.completions.create(model=MODEL, messages=messages)
    return response.choices[0].message.content


def ask_structured[T: BaseModel](messages: list[dict], response_format: type[T]) -> T:
    """Strict json_schema reply parsed into `response_format`.

    require_parameters routes only to providers that honor response_format.
    """
    response = client().chat.completions.parse(
        model=MODEL,
        messages=messages,
        response_format=response_format,
        extra_body={"provider": {"require_parameters": True}},
    )
    return response.choices[0].message.parsed
