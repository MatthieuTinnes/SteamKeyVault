"""Helpers for shared keys."""
import re

from django.db.models import Q
from django.utils import timezone

from .models import ShareKeyToken

# Envelope written by the frontend (utils/crypto.ts): v1.<iv>.<ciphertext>, both in base64.
_ENVELOPE_RE = re.compile(r'v1\.[A-Za-z0-9+/]+={0,2}\.[A-Za-z0-9+/]+={0,2}')


def is_encrypted_envelope(value: str) -> bool:
    return bool(_ENVELOPE_RE.fullmatch(value))


def purge_finished_shares() -> int:
    """Clear the key of the shares that can no longer be revealed. Returns the number cleared."""
    return (
        ShareKeyToken.objects
        .filter(Q(revealed_at__isnull=False) | Q(expires_at__lte=timezone.now()))
        .exclude(shared_key='')
        .update(shared_key='')
    )
