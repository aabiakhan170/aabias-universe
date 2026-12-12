"""Central configuration for AABIA'S UNIVERSE.

Everything that might change between your laptop and the hosting platform is
read from environment variables, with safe defaults for local development.
"""
import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent


def _flag(name: str, default: str = "0") -> bool:
    return os.environ.get(name, default).strip().lower() in {"1", "true", "yes", "on"}


class Config:
    # --- Flask -----------------------------------------------------------
    SECRET_KEY = os.environ.get("SECRET_KEY", "dev-only-change-me")
    MAX_CONTENT_LENGTH = 32 * 1024  # contact payloads are tiny; refuse anything bigger
    SEND_FILE_MAX_AGE_DEFAULT = int(os.environ.get("STATIC_MAX_AGE", "0" if _flag("FLASK_DEBUG") else "3600"))
    TRUST_PROXY = _flag("TRUST_PROXY")  # set to 1 on Render so client IPs are read correctly
    JSON_SORT_KEYS = False

    # --- Site identity ---------------------------------------------------
    SITE_NAME = "AABIA'S UNIVERSE"
    OWNER = "Aabia Khan"
    TAGLINE = "Exploring ideas. Connecting patterns. Building possibilities."
    EMAIL = "aabiakhan170@gmail.com"
    LINKEDIN = "https://www.linkedin.com/in/aabia-khan-7296ba393/"
    GITHUB = "https://github.com/aabiakhan170"

    # --- Data and files ----------------------------------------------------
    DATA_DIR = BASE_DIR / "data"
    CV_FILE = "documents/Aabia_Khan_CV.pdf"  # relative to /static
    MESSAGES_FILE = Path(os.environ.get("MESSAGES_FILE", str(BASE_DIR / "data" / "messages.jsonl")))

    # --- Contact form ------------------------------------------------------
    CONTACT_TO = os.environ.get("CONTACT_TO", EMAIL)
    SMTP_HOST = os.environ.get("SMTP_HOST", "")  # e.g. smtp.gmail.com
    SMTP_PORT = int(os.environ.get("SMTP_PORT", "587"))
    SMTP_USER = os.environ.get("SMTP_USER", "")
    SMTP_PASSWORD = os.environ.get("SMTP_PASSWORD", "")  # Gmail: use an App Password
    RATE_LIMIT_MAX = int(os.environ.get("RATE_LIMIT_MAX", "5"))  # messages per window per visitor
    RATE_LIMIT_WINDOW = int(os.environ.get("RATE_LIMIT_WINDOW", "3600"))  # seconds
