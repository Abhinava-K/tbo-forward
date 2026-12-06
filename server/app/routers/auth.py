"""Authentication and session validation endpoints."""

from fastapi import APIRouter, Header, HTTPException

from app.engine.auth import (
    authenticate_user,
    register_user,
    revoke_session_token,
    validate_session_token,
)
from app.schemas import AuthSessionResponse, LoginRequest, SignUpRequest

router = APIRouter(prefix="/api/v1/auth", tags=["Authentication"])


def _extract_bearer(authorization: str | None) -> str:
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status_code=401, detail="Missing or invalid Authorization header.")
    token = authorization.split(" ", 1)[1].strip()
    if not token:
        raise HTTPException(status_code=401, detail="Empty session token.")
    return token


@router.post("/signup", response_model=AuthSessionResponse)
def signup_endpoint(req: SignUpRequest):
    try:
        return register_user(req)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@router.post("/login", response_model=AuthSessionResponse)
def login_endpoint(req: LoginRequest):
    try:
        return authenticate_user(req)
    except ValueError as exc:
        raise HTTPException(status_code=401, detail=str(exc)) from exc


@router.get("/me")
def session_me_endpoint(authorization: str | None = Header(default=None)):
    token = _extract_bearer(authorization)
    validated = validate_session_token(token)
    if validated is None:
        raise HTTPException(status_code=401, detail="Session expired or invalid. Please sign in again.")
    user, expires_at = validated
    return {"user": user, "expires_at": expires_at}


@router.post("/logout")
def logout_endpoint(authorization: str | None = Header(default=None)):
    if authorization and authorization.lower().startswith("bearer "):
        token = authorization.split(" ", 1)[1].strip()
        if token:
            revoke_session_token(token)
    return {"status": "LOGGED_OUT"}
