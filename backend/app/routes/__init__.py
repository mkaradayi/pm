from fastapi import APIRouter

from app.routes import auth, boards, chat, health

api_router = APIRouter(prefix="/api")
api_router.include_router(health.router)
api_router.include_router(auth.router)
api_router.include_router(boards.router)
api_router.include_router(chat.router)
