import secrets
from typing import Annotated

from fastapi import Cookie, Depends, HTTPException

USERNAME = "user"
PASSWORD = "password"
COOKIE_NAME = "session"

# token -> username; cleared on server restart
sessions: dict[str, str] = {}


def check_credentials(username: str, password: str) -> bool:
    return username == USERNAME and password == PASSWORD


def create_session(username: str) -> str:
    token = secrets.token_urlsafe(32)
    sessions[token] = username
    return token


def end_session(token: str | None):
    sessions.pop(token, None)


def current_user(session: str | None = Cookie(default=None)) -> str:
    if session not in sessions:
        raise HTTPException(status_code=401, detail="Not signed in")
    return sessions[session]


CurrentUser = Annotated[str, Depends(current_user)]
