import hashlib
import hmac
import secrets
from typing import Annotated

from fastapi import Cookie, Depends, HTTPException

from app import db
from app.models import User

# Seeded on startup so the MVP credentials keep working
SEED_USERNAME = "user"
SEED_PASSWORD = "password"
COOKIE_NAME = "session"


def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)
    digest = hashlib.scrypt(password.encode(), salt=salt, n=2**14, r=8, p=1)
    return f"scrypt${salt.hex()}${digest.hex()}"


def verify_password(password: str, stored: str) -> bool:
    if not stored.startswith("scrypt$"):
        return False
    _, salt, digest = stored.split("$")
    actual = hashlib.scrypt(
        password.encode(), salt=bytes.fromhex(salt), n=2**14, r=8, p=1
    )
    return hmac.compare_digest(actual.hex(), digest)


def authenticate(username: str, password: str) -> User | None:
    found = db.get_password_hash(username)
    if found and verify_password(password, found[1]):
        return found[0]
    return None


def create_session(user: User) -> str:
    token = secrets.token_urlsafe(32)
    db.create_session(token, user.id)
    return token


def current_user(session: str | None = Cookie(default=None)) -> User:
    user = db.get_session_user(session) if session else None
    if user is None:
        raise HTTPException(status_code=401, detail="Not signed in")
    return user


CurrentUser = Annotated[User, Depends(current_user)]
