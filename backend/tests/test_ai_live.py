"""Live OpenRouter tests. Skipped when OPENROUTER_API_KEY is not available."""

import os
from pathlib import Path

import pytest
from dotenv import load_dotenv

from app.ai import ask

load_dotenv(Path(__file__).parents[2] / ".env")

pytestmark = pytest.mark.skipif(
    not os.environ.get("OPENROUTER_API_KEY"), reason="OPENROUTER_API_KEY not set"
)


def test_two_plus_two():
    reply = ask([{"role": "user", "content": "What is 2+2? Reply with just the number."}])
    assert "4" in reply
