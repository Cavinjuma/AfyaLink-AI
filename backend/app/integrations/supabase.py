from functools import lru_cache

from supabase import Client, create_client


@lru_cache
def supabase_client(url: str, secret_key: str) -> Client:
    return create_client(url, secret_key)
