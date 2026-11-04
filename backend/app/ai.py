import os

from openai import OpenAI

MODEL = "openai/gpt-oss-120b"


def client() -> OpenAI:
    return OpenAI(
        base_url="https://openrouter.ai/api/v1",
        api_key=os.environ["OPENROUTER_API_KEY"],
    )


def ask(messages: list[dict]) -> str:
    response = client().chat.completions.create(model=MODEL, messages=messages)
    return response.choices[0].message.content
