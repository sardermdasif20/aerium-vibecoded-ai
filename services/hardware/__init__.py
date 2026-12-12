"""Authenticated device gateway, isolated from the user's workspace records."""
from .api import router

__all__ = ["router"]
