import json
import re
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import app as app_module  # noqa: E402
from config import Config  # noqa: E402


@pytest.fixture()
def client(tmp_path):
    class TestConfig(Config):
        TESTING = True
        MESSAGES_FILE = tmp_path / "messages.jsonl"
        SMTP_HOST = ""
        RATE_LIMIT_MAX = 3

    app_module._rate_hits.clear()
    return app_module.create_app(TestConfig).test_client()


PAGES = ["/", "/about", "/mathematics", "/machine-learning", "/research", "/projects", "/contact", "/curiosity"]


@pytest.mark.parametrize("path", PAGES)
def test_pages_render(client, path):
    r = client.get(path)
    assert r.status_code == 200
    html = r.get_data(as_text=True)
    assert "AABIA" in html.upper()
    assert "Jinja" not in html and "{{" not in html and "{%" not in html


def test_every_project_page(client):
    data = client.get("/api/projects").get_json()
    projects = data["projects"] if isinstance(data, dict) else data
    assert projects
    for p in projects:
        assert client.get(f"/projects/{p['slug']}").status_code == 200
        assert client.get(f"/projects/{p['slug']}?partial=1").status_code == 200


def test_unknown_routes_are_404(client):
    assert client.get("/nope").status_code == 404
    assert client.get("/projects/not-a-project").status_code == 404


def test_health_and_robots(client):
    assert client.get("/healthz").get_json() == {"status": "ok"}
    assert client.get("/robots.txt").status_code == 200


def test_no_phone_number_or_cgpa_anywhere(client):
    blob = " ".join(client.get(p).get_data(as_text=True) for p in PAGES)
    blob += " ".join(f.read_text() for f in Path("data").glob("*.json"))
    assert "cgpa" not in blob.lower()
    assert "tel:" not in blob
    assert not re.search(r"(\+92|\b0092|\b03\d{2})[\s-]?\d{3}[\s-]?\d{4}", blob)  # Pakistani mobile formats


def test_cv_download(client):
    r = client.get("/download-cv")
    assert r.status_code == 200
    assert r.mimetype == "application/pdf"


VALID = {"name": "Test Person", "email": "test@example.com", "subject": "Hello", "reason": "collaboration", "message": "A message long enough to pass."}


def test_contact_saves_message(client, tmp_path):
    r = client.post("/api/contact", json=VALID)
    assert r.status_code == 200 and r.get_json()["ok"] is True
    lines = (tmp_path / "messages.jsonl").read_text().strip().splitlines()
    assert len(lines) == 1
    saved = json.loads(lines[0])
    assert saved["email"] == "test@example.com" and saved["reason"] == "collaboration"


def test_contact_validation(client):
    r = client.post("/api/contact", json={**VALID, "email": "not-an-email", "message": "short"})
    assert r.status_code == 400
    errors = r.get_json()["errors"]
    assert "email" in errors and "message" in errors


def test_contact_honeypot_silently_drops(client, tmp_path):
    r = client.post("/api/contact", json={**VALID, "website": "http://spam.example"})
    assert r.status_code == 200
    assert not (tmp_path / "messages.jsonl").exists()


def test_contact_rate_limit(client):
    codes = [client.post("/api/contact", json=VALID).status_code for _ in range(5)]
    assert codes[:3] == [200, 200, 200] and codes[3] == 429


def test_contact_header_injection_is_flattened(client, tmp_path):
    client.post("/api/contact", json={**VALID, "subject": "Hi\r\nBcc: victim@example.com"})
    saved = json.loads((tmp_path / "messages.jsonl").read_text().splitlines()[0])
    assert "\n" not in saved["subject"] and "\r" not in saved["subject"]


def test_contact_rejects_non_json(client):
    assert client.post("/api/contact", data="x", content_type="text/plain").status_code == 400


def test_no_js_form_post_redirects(client):
    r = client.post("/contact", data=VALID)
    assert r.status_code == 302 and "status=sent" in r.headers["Location"]


def test_security_headers(client):
    h = client.get("/").headers
    assert h.get("X-Content-Type-Options") == "nosniff"
