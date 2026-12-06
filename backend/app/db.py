import os
import sqlite3
from contextlib import contextmanager
from pathlib import Path

from app.auth import USERNAME
from app.models import BoardData
from app.seed import DEFAULT_BOARD

SCHEMA = """
CREATE TABLE IF NOT EXISTS users (
    id       INTEGER PRIMARY KEY,
    username TEXT NOT NULL UNIQUE
);
CREATE TABLE IF NOT EXISTS boards (
    id      INTEGER PRIMARY KEY,
    user_id INTEGER NOT NULL UNIQUE REFERENCES users(id),
    data    TEXT NOT NULL
);
"""


def db_path() -> Path:
    return Path(os.environ.get("PM_DB_PATH", "data/pm.db"))


@contextmanager
def connect():
    conn = sqlite3.connect(db_path())
    try:
        with conn:  # commits on success, rolls back on error
            yield conn
    finally:
        conn.close()


def init_db():
    db_path().parent.mkdir(parents=True, exist_ok=True)
    with connect() as conn:
        conn.executescript(SCHEMA)
        conn.execute("INSERT OR IGNORE INTO users (username) VALUES (?)", (USERNAME,))


def get_user_id(conn: sqlite3.Connection, username: str) -> int:
    return conn.execute(
        "SELECT id FROM users WHERE username = ?", (username,)
    ).fetchone()[0]


def get_board(username: str) -> BoardData:
    with connect() as conn:
        user_id = get_user_id(conn, username)
        row = conn.execute(
            "SELECT data FROM boards WHERE user_id = ?", (user_id,)
        ).fetchone()
        if row:
            return BoardData.model_validate_json(row[0])
        conn.execute(
            "INSERT INTO boards (user_id, data) VALUES (?, ?)",
            (user_id, DEFAULT_BOARD.model_dump_json()),
        )
        return DEFAULT_BOARD


def save_board(username: str, board: BoardData):
    with connect() as conn:
        user_id = get_user_id(conn, username)
        conn.execute(
            "INSERT INTO boards (user_id, data) VALUES (?, ?) "
            "ON CONFLICT(user_id) DO UPDATE SET data = excluded.data",
            (user_id, board.model_dump_json()),
        )
