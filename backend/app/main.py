from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles

from app import auth
from app.db import init_db
from app.routes import api_router

# Populated with the frontend static export in the Docker image
STATIC_DIR = Path(__file__).parent.parent / "static"


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db(auth.SEED_USERNAME, auth.hash_password(auth.SEED_PASSWORD))
    yield


app = FastAPI(lifespan=lifespan)
app.include_router(api_router)
# Mounted last so /api routes take precedence
app.mount(
    "/", StaticFiles(directory=STATIC_DIR, html=True, check_dir=False), name="static"
)
