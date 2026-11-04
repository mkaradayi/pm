import secrets

from fastapi import APIRouter, Cookie, HTTPException, Response
from pydantic import BaseModel

USERNAME = "user"
PASSWORD = "password"
COOKIE_NAME = "session"

# token -> username; cleared on server restart
sessions: dict[str, str] = {}

router = APIRouter(prefix="/api")


class LoginRequest(BaseModel):
    username: str
    password: str


def current_user(session: str | None = Cookie(default=None)) -> str:
    if session not in sessions:
        raise HTTPException(status_code=401, detail="Not signed in")
    return sessions[session]


@router.post("/login")
def login(body: LoginRequest, response: Response):
    if body.username != USERNAME or body.password != PASSWORD:
        raise HTTPException(status_code=401, detail="Invalid username or password")
    token = secrets.token_urlsafe(32)
    sessions[token] = body.username
    response.set_cookie(COOKIE_NAME, token, httponly=True, samesite="lax")
    return {"username": body.username}


@router.post("/logout")
def logout(response: Response, session: str | None = Cookie(default=None)):
    sessions.pop(session, None)
    response.delete_cookie(COOKIE_NAME)
    return {"ok": True}


@router.get("/me")
def me(session: str | None = Cookie(default=None)):
    return {"username": current_user(session)}
