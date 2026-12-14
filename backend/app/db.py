import os
import sqlite3
from contextlib import contextmanager
from datetime import UTC, datetime, timedelta
from pathlib import Path

from app.models import BoardData, BoardSummary, RevisionSource, RevisionSummary, User
from app.seed import DEFAULT_BOARD, EMPTY_BOARD

SCHEMA_VERSION = 3
FIRST_BOARD_NAME = "My Board"
SESSION_LIFETIME = timedelta(days=30)
# Revisions kept per board, and the window in which user saves update one revision
MAX_REVISIONS = 50
REVISION_MERGE_WINDOW = timedelta(seconds=10)

SCHEMA = """
CREATE TABLE IF NOT EXISTS users (
    id            INTEGER PRIMARY KEY,
    username      TEXT NOT NULL UNIQUE COLLATE NOCASE,
    password_hash TEXT NOT NULL,
    created_at    TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
    token      TEXT PRIMARY KEY,
    user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS boards (
    id         INTEGER PRIMARY KEY,
    user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    name       TEXT NOT NULL,
    data       TEXT NOT NULL,
    version    INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS boards_user_id ON boards(user_id);
CREATE TABLE IF NOT EXISTS board_revisions (
    id         INTEGER PRIMARY KEY,
    board_id   INTEGER NOT NULL REFERENCES boards(id) ON DELETE CASCADE,
    data       TEXT NOT NULL,
    source     TEXT NOT NULL,
    created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS board_revisions_board_id ON board_revisions(board_id);
"""

# Version 0 (Parts 5-10): users(id, username), boards(id, user_id UNIQUE, data), no sessions
MIGRATE_V0 = """
ALTER TABLE users RENAME TO users_v0;
ALTER TABLE boards RENAME TO boards_v0;
{schema}
INSERT INTO users (id, username, password_hash, created_at)
    SELECT id, username, '', '{now}' FROM users_v0;
INSERT INTO boards (user_id, name, data, created_at, updated_at)
    SELECT user_id, 'My Board', data, '{now}', '{now}' FROM boards_v0;
DROP TABLE boards_v0;
DROP TABLE users_v0;
"""


def db_path() -> Path:
    return Path(os.environ.get("PM_DB_PATH", "data/pm.db"))


def now() -> str:
    return datetime.now(UTC).isoformat(timespec="seconds")


@contextmanager
def connect():
    conn = sqlite3.connect(db_path())
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    try:
        with conn:  # commits on success, rolls back on error
            yield conn
    finally:
        conn.close()


def init_db(seed_username: str, seed_password_hash: str):
    """Creates or migrates the schema and makes sure the seed user exists.

    Versions 1 and 2 need no copy: SCHEMA adds the board_revisions table (v2),
    boards gain a version column (v3), and the backfill below gives existing
    boards their first revision.
    """
    db_path().parent.mkdir(parents=True, exist_ok=True)
    with connect() as conn:
        version = conn.execute("PRAGMA user_version").fetchone()[0]
        has_tables = conn.execute(
            "SELECT 1 FROM sqlite_master WHERE name = 'users'"
        ).fetchone()
        if version == 0 and has_tables:
            # executescript commits first; the copy runs in one transaction
            conn.executescript(
                f"BEGIN;{MIGRATE_V0.format(schema=SCHEMA, now=now())}COMMIT;"
            )
        else:
            if version in (1, 2):
                conn.execute(
                    "ALTER TABLE boards ADD COLUMN version INTEGER NOT NULL DEFAULT 1"
                )
            conn.executescript(SCHEMA)
        conn.execute(f"PRAGMA user_version = {SCHEMA_VERSION}")
        # Seed user, and fill in its password if it was migrated without one
        conn.execute(
            "INSERT INTO users (username, password_hash, created_at) VALUES (?, ?, ?) "
            "ON CONFLICT(username) DO UPDATE SET password_hash = excluded.password_hash "
            "WHERE users.password_hash = ''",
            (seed_username, seed_password_hash, now()),
        )
        # Every user has at least one board: give users without one the seed board
        # (the seed user, and users migrated without a board)
        conn.execute(
            "INSERT INTO boards (user_id, name, data, created_at, updated_at) "
            "SELECT id, ?, ?, ?, ? FROM users "
            "WHERE id NOT IN (SELECT user_id FROM boards)",
            (FIRST_BOARD_NAME, DEFAULT_BOARD.model_dump_json(), now(), now()),
        )
        # Every board has at least one revision
        conn.execute(
            "INSERT INTO board_revisions (board_id, data, source, created_at) "
            "SELECT id, data, 'create', updated_at FROM boards "
            "WHERE id NOT IN (SELECT board_id FROM board_revisions)"
        )


# Users


def to_user(row: sqlite3.Row | None) -> User | None:
    return User(id=row["id"], username=row["username"]) if row else None


def create_user(username: str, password_hash: str) -> User | None:
    """Returns None if the username is taken (case-insensitive)."""
    with connect() as conn:
        try:
            cursor = conn.execute(
                "INSERT INTO users (username, password_hash, created_at) VALUES (?, ?, ?)",
                (username, password_hash, now()),
            )
        except sqlite3.IntegrityError:
            return None
        insert_board(conn, cursor.lastrowid, FIRST_BOARD_NAME, DEFAULT_BOARD)
        return User(id=cursor.lastrowid, username=username)


def get_password_hash(username: str) -> tuple[User, str] | None:
    with connect() as conn:
        row = conn.execute(
            "SELECT id, username, password_hash FROM users WHERE username = ?",
            (username,),
        ).fetchone()
    return (to_user(row), row["password_hash"]) if row else None


def get_user_password_hash(user_id: int) -> str:
    with connect() as conn:
        return conn.execute(
            "SELECT password_hash FROM users WHERE id = ?", (user_id,)
        ).fetchone()[0]


def set_password_hash(user_id: int, password_hash: str):
    with connect() as conn:
        conn.execute(
            "UPDATE users SET password_hash = ? WHERE id = ?", (password_hash, user_id)
        )


def delete_user(user_id: int):
    with connect() as conn:
        conn.execute("DELETE FROM users WHERE id = ?", (user_id,))


# Sessions


def create_session(token: str, user_id: int):
    expires_at = (datetime.now(UTC) + SESSION_LIFETIME).isoformat(timespec="seconds")
    with connect() as conn:
        conn.execute("DELETE FROM sessions WHERE expires_at < ?", (now(),))
        conn.execute(
            "INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)",
            (token, user_id, expires_at),
        )


def get_session_user(token: str) -> User | None:
    with connect() as conn:
        row = conn.execute(
            "SELECT users.id, users.username FROM sessions "
            "JOIN users ON users.id = sessions.user_id "
            "WHERE token = ? AND expires_at > ?",
            (token, now()),
        ).fetchone()
    return to_user(row)


def delete_session(token: str):
    with connect() as conn:
        conn.execute("DELETE FROM sessions WHERE token = ?", (token,))


def delete_other_sessions(user_id: int, keep_token: str):
    with connect() as conn:
        conn.execute(
            "DELETE FROM sessions WHERE user_id = ? AND token != ?",
            (user_id, keep_token),
        )


# Boards


def insert_board(
    conn: sqlite3.Connection, user_id: int, name: str, board: BoardData
) -> int:
    """Inserts a board with its first revision; returns the board id."""
    cursor = conn.execute(
        "INSERT INTO boards (user_id, name, data, created_at, updated_at) "
        "VALUES (?, ?, ?, ?, ?)",
        (user_id, name, board.model_dump_json(), now(), now()),
    )
    add_revision(conn, cursor.lastrowid, board.model_dump_json(), "create")
    return cursor.lastrowid


def add_revision(
    conn: sqlite3.Connection, board_id: int, data: str, source: RevisionSource
) -> int:
    """Stores a board state and returns its revision id.

    A user save shortly after another user save updates that revision, so a
    burst of edits (typing a column title) is one revision.
    """
    if source == "user":
        latest = conn.execute(
            "SELECT id, source, created_at FROM board_revisions "
            "WHERE board_id = ? ORDER BY id DESC LIMIT 1",
            (board_id,),
        ).fetchone()
        cutoff = (datetime.now(UTC) - REVISION_MERGE_WINDOW).isoformat(
            timespec="seconds"
        )
        if latest and latest["source"] == "user" and latest["created_at"] >= cutoff:
            conn.execute(
                "UPDATE board_revisions SET data = ? WHERE id = ?", (data, latest["id"])
            )
            return latest["id"]
    cursor = conn.execute(
        "INSERT INTO board_revisions (board_id, data, source, created_at) "
        "VALUES (?, ?, ?, ?)",
        (board_id, data, source, now()),
    )
    conn.execute(
        "DELETE FROM board_revisions WHERE board_id = ? AND id NOT IN "
        "(SELECT id FROM board_revisions WHERE board_id = ? ORDER BY id DESC LIMIT ?)",
        (board_id, board_id, MAX_REVISIONS),
    )
    return cursor.lastrowid


def to_summary(row: sqlite3.Row) -> BoardSummary:
    data = BoardData.model_validate_json(row["data"])
    return BoardSummary(
        id=row["id"],
        name=row["name"],
        cardCount=sum(not card.archived for card in data.cards.values()),
        updatedAt=row["updated_at"],
    )


def list_boards(user_id: int) -> list[BoardSummary]:
    """The user's boards, oldest first."""
    with connect() as conn:
        rows = conn.execute(
            "SELECT id, name, data, updated_at FROM boards WHERE user_id = ? ORDER BY id",
            (user_id,),
        ).fetchall()
    return [to_summary(row) for row in rows]


def list_boards_with_data(user_id: int) -> list[tuple[BoardSummary, BoardData]]:
    """Like list_boards, with each board's data."""
    summaries = list_boards(user_id)
    with connect() as conn:
        rows = conn.execute(
            "SELECT id, data FROM boards WHERE user_id = ?", (user_id,)
        ).fetchall()
    data = {row["id"]: BoardData.model_validate_json(row["data"]) for row in rows}
    return [(summary, data[summary.id]) for summary in summaries]


def create_board(user_id: int, name: str) -> BoardSummary:
    """A new board with the fixed columns and no cards."""
    with connect() as conn:
        board_id = insert_board(conn, user_id, name, EMPTY_BOARD)
        row = conn.execute(
            "SELECT id, name, data, updated_at FROM boards WHERE id = ?", (board_id,)
        ).fetchone()
    return to_summary(row)


class VersionConflict(Exception):
    """The board changed since the version a save was based on."""


def get_board(user_id: int, board_id: int) -> tuple[BoardData, int] | None:
    """The board and its version (incremented by every save)."""
    with connect() as conn:
        row = conn.execute(
            "SELECT data, version FROM boards WHERE id = ? AND user_id = ?",
            (board_id, user_id),
        ).fetchone()
    return (BoardData.model_validate_json(row["data"]), row["version"]) if row else None


def save_board(
    user_id: int,
    board_id: int,
    board: BoardData,
    source: RevisionSource = "user",
    expected_version: int | None = None,
) -> int | None:
    """Saves the board and returns its new version; None if the user has no such board.

    With expected_version, raises VersionConflict if the board's version differs.
    """
    data = board.model_dump_json()
    with connect() as conn:
        row = conn.execute(
            "UPDATE boards SET data = ?, updated_at = ?, version = version + 1 "
            "WHERE id = ? AND user_id = ? AND (? IS NULL OR version = ?) "
            "RETURNING version",
            (data, now(), board_id, user_id, expected_version, expected_version),
        ).fetchone()
        if row is None:
            exists = conn.execute(
                "SELECT 1 FROM boards WHERE id = ? AND user_id = ?", (board_id, user_id)
            ).fetchone()
            if exists:
                raise VersionConflict
            return None
        add_revision(conn, board_id, data, source)
        return row["version"]


def latest_revision_id(board_id: int) -> int:
    with connect() as conn:
        return conn.execute(
            "SELECT MAX(id) FROM board_revisions WHERE board_id = ?", (board_id,)
        ).fetchone()[0]


def list_revisions(user_id: int, board_id: int) -> list[RevisionSummary]:
    """The board's revisions, newest first (empty if not the user's board)."""
    with connect() as conn:
        rows = conn.execute(
            "SELECT r.id, r.source, r.created_at, r.data FROM board_revisions r "
            "JOIN boards b ON b.id = r.board_id "
            "WHERE r.board_id = ? AND b.user_id = ? ORDER BY r.id DESC",
            (board_id, user_id),
        ).fetchall()
    return [
        RevisionSummary(
            id=row["id"],
            source=row["source"],
            createdAt=row["created_at"],
            cardCount=sum(
                not card.archived
                for card in BoardData.model_validate_json(row["data"]).cards.values()
            ),
        )
        for row in rows
    ]


def get_revision(user_id: int, board_id: int, revision_id: int) -> BoardData | None:
    with connect() as conn:
        row = conn.execute(
            "SELECT r.data FROM board_revisions r JOIN boards b ON b.id = r.board_id "
            "WHERE r.id = ? AND r.board_id = ? AND b.user_id = ?",
            (revision_id, board_id, user_id),
        ).fetchone()
    return BoardData.model_validate_json(row["data"]) if row else None


def rename_board(user_id: int, board_id: int, name: str) -> BoardSummary | None:
    with connect() as conn:
        conn.execute(
            "UPDATE boards SET name = ?, updated_at = ? WHERE id = ? AND user_id = ?",
            (name, now(), board_id, user_id),
        )
        row = conn.execute(
            "SELECT id, name, data, updated_at FROM boards WHERE id = ? AND user_id = ?",
            (board_id, user_id),
        ).fetchone()
    return to_summary(row) if row else None


def count_boards(user_id: int) -> int:
    with connect() as conn:
        return conn.execute(
            "SELECT COUNT(*) FROM boards WHERE user_id = ?", (user_id,)
        ).fetchone()[0]


def delete_board(user_id: int, board_id: int) -> bool:
    with connect() as conn:
        cursor = conn.execute(
            "DELETE FROM boards WHERE id = ? AND user_id = ?", (board_id, user_id)
        )
    return cursor.rowcount == 1
