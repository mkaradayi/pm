from pathlib import Path

from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles

from app.auth import router as auth_router

# Populated with the frontend static export in the Docker image
STATIC_DIR = Path(__file__).parent.parent / "static"

app = FastAPI()
app.include_router(auth_router)


@app.get("/api/health")
def health():
    return {"status": "ok"}


app.mount(
    "/", StaticFiles(directory=STATIC_DIR, html=True, check_dir=False), name="static"
)
