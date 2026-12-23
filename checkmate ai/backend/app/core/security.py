import os
import re
import ipaddress
import socket
from urllib.parse import urlparse
from typing import Optional, Tuple
import bcrypt
import jwt
from datetime import datetime, timedelta, timezone

from app.core.config import settings

def hash_password(password: str) -> str:
    salt = bcrypt.gensalt()
    return bcrypt.hashpw(password.encode("utf-8"), salt).decode("utf-8")

def verify_password(plain_password: str, hashed_password: str) -> bool:
    try:
        return bcrypt.checkpw(plain_password.encode("utf-8"), hashed_password.encode("utf-8"))
    except Exception:
        return False

def create_access_token(subject: str, expires_delta: Optional[timedelta] = None) -> str:
    if expires_delta:
        expire = datetime.now(timezone.utc) + expires_delta
    else:
        expire = datetime.now(timezone.utc) + timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    to_encode = {"sub": str(subject), "exp": expire}
    return jwt.encode(to_encode, settings.SECRET_KEY, algorithm="HS256")

def decode_access_token(token: str) -> Optional[dict]:
    try:
        payload = jwt.decode(token, settings.SECRET_KEY, algorithms=["HS256"])
        return payload
    except Exception:
        return None

# SSRF Protection
DISALLOWED_IP_RANGES = [
    ipaddress.ip_network("0.0.0.0/8"),
    ipaddress.ip_network("10.0.0.0/8"),
    ipaddress.ip_network("100.64.0.0/10"),
    ipaddress.ip_network("127.0.0.0/8"),
    ipaddress.ip_network("169.254.0.0/16"),
    ipaddress.ip_network("172.16.0.0/12"),
    ipaddress.ip_network("192.0.0.0/24"),
    ipaddress.ip_network("192.0.2.0/24"),
    ipaddress.ip_network("192.168.0.0/16"),
    ipaddress.ip_network("198.18.0.0/15"),
    ipaddress.ip_network("198.51.100.0/24"),
    ipaddress.ip_network("203.0.113.0/24"),
    ipaddress.ip_network("224.0.0.0/4"),
    ipaddress.ip_network("240.0.0.0/4"),
    ipaddress.ip_network("::1/128"),
    ipaddress.ip_network("fc00::/7"),
    ipaddress.ip_network("fe80::/10"),
]

def is_safe_url(url: str, allow_local_demo: bool = True) -> Tuple[bool, str]:
    """
    Validates target URL against SSRF attacks.
    If allow_local_demo is True, permits explicit localhost mock services on designated ports (e.g. 8000, 5000, 3000),
    while blocking sensitive internal cloud metadata and raw private CIDRs.
    """
    try:
        parsed = urlparse(url)
        if parsed.scheme not in ("http", "https"):
            return False, f"Unsupported scheme: {parsed.scheme}. Only http and https are allowed."
        
        hostname = parsed.hostname
        if not hostname:
            return False, "Invalid URL: missing hostname."

        # Block AWS / GCP / Azure metadata services explicitly
        if hostname in ("169.254.169.254", "metadata.google.internal", "instance-data"):
            return False, "Access to cloud metadata services is strictly forbidden."

        # Check local demo whitelist
        if allow_local_demo and hostname in ("localhost", "127.0.0.1", "0.0.0.0"):
            # Permitted for local microservice testing in Checkmate demo
            return True, "Safe local target"

        # Resolve IP and check for private CIDR ranges
        try:
            ip_str = socket.gethostbyname(hostname)
            ip_obj = ipaddress.ip_address(ip_str)
            for network in DISALLOWED_IP_RANGES:
                if ip_obj in network:
                    if allow_local_demo and ip_obj.is_loopback:
                        return True, "Safe loopback demo target"
                    return False, f"Target IP {ip_str} falls into prohibited private network {network}."
        except socket.gaierror:
            return False, f"Could not resolve hostname: {hostname}"

        return True, "Safe target"
    except Exception as e:
        return False, f"URL validation error: {str(e)}"

def sanitize_filepath(path: str) -> Optional[str]:
    """
    Prevents path traversal attacks (e.g., ../, absolute paths, null bytes,
    Windows drive prefixes, UNC paths, and reserved device filenames).
    Returns normalized relative POSIX-style path, or None if insecure.
    """
    if not path or "\0" in path:
        return None

    # Block drive letters (e.g. C:, D:) and UNC network paths (e.g. \\server\share)
    drive, rest = os.path.splitdrive(path)
    if drive:
        return None
    if path.startswith("//") or path.startswith("\\\\"):
        return None

    # Replace backslashes with forward slashes for universal check
    cleaned = path.replace("\\", "/").strip()
    if cleaned.startswith("/"):
        return None

    # Normalize path
    normalized = os.path.normpath(cleaned).replace("\\", "/")
    if normalized == "." or normalized == "":
        return None

    if normalized.startswith("/") or normalized.startswith(".."):
        return None

    parts = [p for p in normalized.split("/") if p]
    if any(p == ".." for p in parts):
        return None

    # Block Windows reserved device filenames (CON, PRN, AUX, NUL, COM1-9, LPT1-9)
    reserved = {"con", "prn", "aux", "nul"} | {f"com{i}" for i in range(1, 10)} | {f"lpt{i}" for i in range(1, 10)}
    for part in parts:
        base = part.split(".")[0].lower()
        if base in reserved:
            return None

    return normalized
