import uuid
from fastapi import Request
from fastapi.responses import JSONResponse


class PlanScopeError(Exception):
    def __init__(self, code: str, message: str, status_code: int = 400, details: str | None = None):
        super().__init__(message)
        self.code = code
        self.message = message
        self.status_code = status_code
        self.details = details


async def planscope_error_handler(request: Request, exc: PlanScopeError) -> JSONResponse:
    request_id = getattr(request.state, "request_id", str(uuid.uuid4()))
    return JSONResponse(
        status_code=exc.status_code,
        content={
            "code": exc.code,
            "message": exc.message,
            "details": exc.details,
            "request_id": request_id,
        },
    )


async def unhandled_error_handler(request: Request, _exc: Exception) -> JSONResponse:
    request_id = getattr(request.state, "request_id", str(uuid.uuid4()))
    # Never expose raw stack traces or connection strings to client
    return JSONResponse(
        status_code=500,
        content={
            "code": "INTERNAL_ERROR",
            "message": "An unexpected internal error occurred. Check sandbox diagnostics or retry.",
            "details": None,
            "request_id": request_id,
        },
    )
