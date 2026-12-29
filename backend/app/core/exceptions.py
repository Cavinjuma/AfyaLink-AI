"""Standard error response shape: {"error": {"code", "message"}}."""

import logging

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException

logger = logging.getLogger("afyalink")


def _error(status: int, code: str, message: str, headers=None) -> JSONResponse:
    return JSONResponse(
        {"error": {"code": code, "message": message}}, status_code=status, headers=headers
    )


def register_exception_handlers(app: FastAPI) -> None:
    @app.exception_handler(HTTPException)
    async def http_error(_: Request, exc: HTTPException):
        return _error(exc.status_code, "http_error", str(exc.detail), exc.headers)

    @app.exception_handler(RequestValidationError)
    async def validation_error(_: Request, exc: RequestValidationError):
        # Submitted values are never echoed back: they may hold medical information.
        fields = ", ".join(".".join(str(p) for p in e["loc"]) for e in exc.errors())
        return _error(422, "validation_error", f"Invalid input: {fields}")

    @app.exception_handler(Exception)
    async def unhandled(request: Request, exc: Exception):
        # Log the type only. Exception messages can contain patient data.
        logger.error("Unhandled %s on %s", type(exc).__name__, request.method)
        return _error(500, "internal_error", "An unexpected error occurred")
