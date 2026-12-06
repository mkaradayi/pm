from fastapi import APIRouter, Cookie, HTTPException, Response
from pydantic import BaseModel

from app import auth
from app.auth import CurrentUser

router = APIRouter()


class LoginRequest(BaseModel):
    username: str
    password: str


@router.post("/login")
def login(body: LoginRequest, response: Response):
    if not auth.check_credentials(body.username, body.password):
        raise HTTPException(status_code=401, detail="Invalid username or password")
    token = auth.create_session(body.username)
    response.set_cookie(auth.COOKIE_NAME, token, httponly=True, samesite="lax")
    return {"username": body.username}


@router.post("/logout")
def logout(response: Response, session: str | None = Cookie(default=None)):
    auth.end_session(session)
    response.delete_cookie(auth.COOKIE_NAME)
    return {"ok": True}


@router.get("/me")
def me(username: CurrentUser):
    return {"username": username}
