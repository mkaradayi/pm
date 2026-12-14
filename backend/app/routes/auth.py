from typing import Annotated

from fastapi import APIRouter, Cookie, HTTPException, Response
from pydantic import BaseModel, Field, StringConstraints

from app import auth, db
from app.auth import CurrentUser
from app.models import User

router = APIRouter()

Username = Annotated[
    str,
    StringConstraints(strip_whitespace=True, pattern=r"^[A-Za-z0-9_.-]{3,32}$"),
]
NewPassword = Annotated[str, Field(min_length=8, max_length=128)]


class LoginRequest(BaseModel):
    username: str
    password: str


class RegisterRequest(BaseModel):
    username: Username
    password: NewPassword


class ChangePasswordRequest(BaseModel):
    currentPassword: str
    newPassword: NewPassword


class DeleteAccountRequest(BaseModel):
    password: str


def start_session(user: User, response: Response) -> User:
    token = auth.create_session(user)
    response.set_cookie(
        auth.COOKIE_NAME,
        token,
        httponly=True,
        samesite="lax",
        max_age=int(db.SESSION_LIFETIME.total_seconds()),
    )
    return user


def check_password(user: User, password: str):
    if not auth.verify_password(password, db.get_user_password_hash(user.id)):
        raise HTTPException(status_code=403, detail="Wrong password")


@router.post("/login")
def login(body: LoginRequest, response: Response) -> User:
    user = auth.authenticate(body.username, body.password)
    if user is None:
        raise HTTPException(status_code=401, detail="Invalid username or password")
    return start_session(user, response)


@router.post("/register", status_code=201)
def register(body: RegisterRequest, response: Response) -> User:
    user = db.create_user(body.username, auth.hash_password(body.password))
    if user is None:
        raise HTTPException(status_code=409, detail="Username is already taken")
    return start_session(user, response)


@router.post("/logout")
def logout(response: Response, session: str | None = Cookie(default=None)):
    if session:
        db.delete_session(session)
    response.delete_cookie(auth.COOKIE_NAME)
    return {"ok": True}


@router.get("/me")
def me(user: CurrentUser) -> User:
    return user


@router.post("/account/password")
def change_password(
    body: ChangePasswordRequest, user: CurrentUser, session: str = Cookie()
):
    """Changes the password and signs out every other session."""
    check_password(user, body.currentPassword)
    db.set_password_hash(user.id, auth.hash_password(body.newPassword))
    db.delete_other_sessions(user.id, session)
    return {"ok": True}


@router.post("/account/delete")
def delete_account(body: DeleteAccountRequest, user: CurrentUser, response: Response):
    """Deletes the user with their boards and sessions."""
    check_password(user, body.password)
    db.delete_user(user.id)
    response.delete_cookie(auth.COOKIE_NAME)
    return {"ok": True}
