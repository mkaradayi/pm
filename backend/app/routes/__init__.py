from fastapi import APIRouter

from app.routes import auth, board, chat, health

api_router = APIRouter(prefix="/api")
api_router.include_router(health.router)
api_router.include_router(auth.router)
api_router.include_router(board.router)
api_router.include_router(chat.router)
