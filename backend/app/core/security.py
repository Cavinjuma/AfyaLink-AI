"""Verification of Supabase access tokens against the project's public signing keys."""

from functools import lru_cache
from uuid import UUID

import jwt

# Asymmetric algorithms only, so a public key can never be used as an HMAC secret.
ALGORITHMS = ["ES256", "RS256"]


class InvalidToken(Exception):
    pass


class KeysUnavailable(Exception):
    pass


@lru_cache
def jwks_client(supabase_url: str) -> jwt.PyJWKClient:
    return jwt.PyJWKClient(f"{supabase_url}/auth/v1/.well-known/jwks.json", timeout=5)


def verify_token(token: str, supabase_url: str, keys: jwt.PyJWKClient) -> UUID:
    """Return the user id. Any role claim in the token is deliberately ignored."""
    try:
        key = keys.get_signing_key_from_jwt(token).key
        claims = jwt.decode(
            token,
            key,
            algorithms=ALGORITHMS,
            audience="authenticated",
            issuer=f"{supabase_url}/auth/v1",
            options={"require": ["exp", "sub", "aud", "iss"]},
        )
        return UUID(claims["sub"])
    except jwt.PyJWKClientConnectionError as exc:
        raise KeysUnavailable from exc
    except (jwt.PyJWTError, ValueError) as exc:
        raise InvalidToken from exc
