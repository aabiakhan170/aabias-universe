"""AABIA'S UNIVERSE: Flask application.

Routes serve the six planetary pages, JSON endpoints for the data files, and a
contact backend that stores messages in a JSON Lines file and (optionally)
forwards them by email over SMTP.
"""
from __future__ import annotations

import hashlib
import json
import re
import smtplib
import threading
import time
from datetime import datetime, timezone
from email.message import EmailMessage
from pathlib import Path

import click
from flask import (
    Flask,
    abort,
    jsonify,
    redirect,
    render_template,
    request,
    send_from_directory,
    url_for,
)
from werkzeug.middleware.proxy_fix import ProxyFix

from config import Config

# --------------------------------------------------------------------------
# Data loading (JSON files are re-read automatically when they change)
# --------------------------------------------------------------------------
_cache: dict[str, tuple[float, object]] = {}


def load_data(name: str):
    path = Config.DATA_DIR / name
    mtime = path.stat().st_mtime
    hit = _cache.get(name)
    if hit and hit[0] == mtime:
        return hit[1]
    with path.open(encoding="utf-8") as fh:
        data = json.load(fh)
    _cache[name] = (mtime, data)
    return data


def planets_with_urls() -> list[dict]:
    return [{**p, "url": url_for(p["endpoint"])} for p in load_data("planets.json")]


def planet_by_key(key: str) -> dict:
    return next(p for p in planets_with_urls() if p["key"] == key)


# --------------------------------------------------------------------------
# Case studies (projects and research share one generic shape)
# --------------------------------------------------------------------------
def project_to_case(p: dict) -> dict:
    """Turn a projects.json entry into the generic case-study structure."""
    repo = p.get("repo", "")
    sections = [
        {"title": "Problem statement", "kind": "text", "body": p.get("problem")},
        {"title": "Objective", "kind": "text", "body": p.get("objective")},
        {"title": "Technologies used", "kind": "chips", "items": p.get("technologies", [])},
        {"title": "Methodology", "kind": "list", "items": p.get("methodology", [])},
        {"title": "Implementation", "kind": "list", "items": p.get("implementation", [])},
        {"title": "Results", "kind": "list", "items": p.get("results", [])},
        {"title": "Challenges and lessons learned", "kind": "list", "items": p.get("challenges", [])},
        {"title": "GitHub repository", "kind": "repo", "repo": repo, "note": p.get("repo_note", "")},
    ]
    return {
        "slug": p["slug"],
        "title": p["title"],
        "kicker": p["type"],
        "status": p["status"],
        "summary": p["summary"],
        "tags": p.get("technologies", [])[:4],
        "sections": sections,
        "back_url": url_for("projects"),
        "back_label": "All projects",
    }


def study_to_case(s: dict) -> dict:
    return {
        "slug": s["slug"],
        "title": s["title"],
        "kicker": "Research",
        "status": s["status"],
        "summary": s["summary"],
        "tags": s.get("tags", []),
        "sections": s["sections"],
        "back_url": url_for("research"),
        "back_label": "Back to the Observatory",
    }


# --------------------------------------------------------------------------
# Contact form helpers
# --------------------------------------------------------------------------
EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
REASONS = {"general", "collaboration", "research", "opportunity"}
_rate_lock = threading.Lock()
_rate_hits: dict[str, list[float]] = {}
_file_lock = threading.Lock()


def _one_line(text: str) -> str:
    return re.sub(r"[\r\n\t]+", " ", text).strip()


def clean_contact(payload: dict) -> tuple[dict, dict]:
    name = _one_line(str(payload.get("name", "")))
    email = _one_line(str(payload.get("email", "")))
    subject = _one_line(str(payload.get("subject", "")))
    reason = str(payload.get("reason", "general")).strip().lower()
    message = str(payload.get("message", "")).strip()

    errors: dict[str, str] = {}
    if not 2 <= len(name) <= 80:
        errors["name"] = "Please enter your name (2 to 80 characters)."
    if len(email) > 120 or not EMAIL_RE.match(email):
        errors["email"] = "Please enter a valid email address."
    if len(subject) > 120:
        errors["subject"] = "Please keep the subject under 120 characters."
    if not 10 <= len(message) <= 4000:
        errors["message"] = "Please write a message between 10 and 4000 characters."
    if reason not in REASONS:
        reason = "general"
    return {"name": name, "email": email, "subject": subject, "reason": reason, "message": message}, errors


def visitor_id(secret: str) -> str:
    ip = request.remote_addr or "unknown"
    return hashlib.sha256(f"{secret}:{ip}".encode()).hexdigest()[:12]


def rate_limited(visitor: str, limit: int, window: int) -> bool:
    now = time.time()
    with _rate_lock:
        hits = [t for t in _rate_hits.get(visitor, []) if now - t < window]
        if len(hits) >= limit:
            _rate_hits[visitor] = hits
            return True
        hits.append(now)
        _rate_hits[visitor] = hits
        return False


def save_message(path: Path, record: dict) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with _file_lock, path.open("a", encoding="utf-8") as fh:
        fh.write(json.dumps(record, ensure_ascii=False) + "\n")


def send_email(cfg: dict, record: dict) -> None:
    """Forward a message over SMTP. Runs in a background thread; failures are logged, not raised."""
    msg = EmailMessage()
    subject = record["subject"] or f"New message from {record['name']}"
    msg["Subject"] = f"[Aabia's Universe] {subject}"
    msg["From"] = cfg["SMTP_USER"]
    msg["To"] = cfg["CONTACT_TO"]
    msg["Reply-To"] = record["email"]
    msg.set_content(
        f"Name: {record['name']}\nEmail: {record['email']}\nTopic: {record['reason']}\n\n{record['message']}\n"
    )
    with smtplib.SMTP(cfg["SMTP_HOST"], cfg["SMTP_PORT"], timeout=15) as smtp:
        smtp.starttls()
        smtp.login(cfg["SMTP_USER"], cfg["SMTP_PASSWORD"])
        smtp.send_message(msg)


# --------------------------------------------------------------------------
# Application factory
# --------------------------------------------------------------------------
def create_app(config_object=Config) -> Flask:
    app = Flask(__name__)
    app.config.from_object(config_object)

    if app.config.get("TRUST_PROXY"):
        app.wsgi_app = ProxyFix(app.wsgi_app, x_for=1, x_proto=1, x_host=1)

    static_root = Path(app.static_folder)

    # ---- template context -------------------------------------------------
    @app.context_processor
    def inject_globals():
        vendor = static_root / "vendor"
        local_three = (vendor / "three" / "three.module.js").exists()
        local_gsap = (vendor / "gsap.min.js").exists()
        assets = {
            "three": url_for("static", filename="vendor/three/three.module.js")
            if local_three
            else "https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js",
            "three_addons": url_for("static", filename="vendor/three/addons/")
            if local_three
            else "https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/",
            "gsap": url_for("static", filename="vendor/gsap.min.js")
            if local_gsap
            else "https://cdnjs.cloudflare.com/ajax/libs/gsap/3.12.5/gsap.min.js",
        }
        site = {
            "name": app.config["SITE_NAME"],
            "owner": app.config["OWNER"],
            "tagline": app.config["TAGLINE"],
            "email": app.config["EMAIL"],
            "linkedin": app.config["LINKEDIN"],
            "github": app.config["GITHUB"],
        }
        return {"site": site, "planets": planets_with_urls(), "assets": assets}

    # Items in the JSON that start with "To be added" are write-ups still in progress.
    # They are shown as a quiet "Coming" note instead of a to-do sentence.
    @app.template_test("pending")
    def is_pending(text) -> bool:
        return isinstance(text, str) and text.startswith("To be added")

    @app.template_filter("pending_text")
    def pending_text(text: str) -> str:
        if not is_pending(text):
            return text
        rest = text[len("To be added"):].lstrip(":. ").strip()
        return f"Coming: {rest}" if rest else "Coming soon."

    def page(template: str, name: str, planet: str | None = None, **ctx):
        if planet:
            ctx["planet"] = planet_by_key(planet)
        return render_template(template, page=name, **ctx)

    # ---- pages ------------------------------------------------------------
    @app.get("/")
    def home():
        return page("index.html", "home")

    @app.get("/about")
    def about():
        return page("about.html", "about", "earth", about=load_data("about.json"))

    @app.get("/mathematics")
    def mathematics():
        return page("mathematics.html", "mathematics", "mathora", topics=load_data("mathematics.json"))

    @app.get("/machine-learning")
    def machine_learning():
        skills = load_data("skills.json")
        return page(
            "machine-learning.html",
            "machine-learning",
            "neuron",
            skills=skills,
            skill_index={n["id"]: n for n in skills["nodes"]},
            project_titles={p["slug"]: p["title"] for p in load_data("projects.json")},
        )

    @app.get("/research")
    def research():
        return page("research.html", "research", "observatory", research=load_data("research.json"))

    @app.get("/research/<slug>")
    def research_case(slug: str):
        study = next((s for s in load_data("research.json")["studies"] if s["slug"] == slug), None)
        if study is None:
            abort(404)
        case = study_to_case(study)
        if request.args.get("partial"):
            return render_template("_case_body.html", case=case, heading="h2")
        return page("case.html", "research", "observatory", case=case)

    @app.get("/projects")
    def projects():
        items = load_data("projects.json")
        return page("projects.html", "projects", "orbit", projects=items)

    @app.get("/projects/<slug>")
    def project_case(slug: str):
        items = load_data("projects.json")
        index = next((i for i, p in enumerate(items) if p["slug"] == slug), None)
        if index is None:
            abort(404)
        case = project_to_case(items[index])
        for key, j in (("prev", index - 1), ("next", index + 1)):
            if 0 <= j < len(items):
                case[key] = {"title": items[j]["title"], "url": url_for("project_case", slug=items[j]["slug"])}
        if request.args.get("partial"):
            return render_template("_case_body.html", case=case, heading="h2")
        return page("case.html", "projects", "orbit", case=case)

    @app.get("/curiosity")
    def curiosity():
        """The hidden seventh planet. Not linked anywhere: visitors find it through the satellite."""
        return render_template("curiosity.html", page="curiosity")

    @app.get("/contact")
    def contact():
        return page("contact.html", "contact", "signal", status=request.args.get("status"))

    # ---- contact backend --------------------------------------------------
    def handle_contact(payload: dict):
        """Returns (http_status, body). Used by both the JSON API and the no-JS form."""
        # Honeypot: real visitors never see or fill this field.
        if str(payload.get("website", "")).strip():
            return 200, {"ok": True, "message": "Thank you. Your message is on its way."}

        clean, errors = clean_contact(payload)
        if errors:
            return 400, {"ok": False, "errors": errors}

        visitor = visitor_id(app.config["SECRET_KEY"])
        if rate_limited(visitor, app.config["RATE_LIMIT_MAX"], app.config["RATE_LIMIT_WINDOW"]):
            return 429, {"ok": False, "errors": {"form": "You have sent several messages recently. Please try again later."}}

        record = {
            **clean,
            "received": datetime.now(timezone.utc).isoformat(timespec="seconds"),
            "visitor": visitor,
        }
        saved = True
        try:
            save_message(app.config["MESSAGES_FILE"], record)
        except OSError:
            app.logger.exception("Could not save contact message")
            saved = False

        emailed = False
        cfg = {k: app.config[k] for k in ("SMTP_HOST", "SMTP_PORT", "SMTP_USER", "SMTP_PASSWORD", "CONTACT_TO")}
        if cfg["SMTP_HOST"] and cfg["SMTP_USER"] and cfg["SMTP_PASSWORD"]:
            def _worker():
                try:
                    send_email(cfg, record)
                except Exception:  # noqa: BLE001 - never let email trouble crash a request thread
                    app.logger.exception("SMTP delivery failed")

            threading.Thread(target=_worker, daemon=True).start()
            emailed = True

        if not saved and not emailed:
            return 500, {"ok": False, "errors": {"form": "Something went wrong on my side. Please email me directly instead."}}
        return 200, {"ok": True, "message": "Thank you. Your message has been sent."}

    @app.post("/api/contact")
    def api_contact():
        payload = request.get_json(silent=True)
        if not isinstance(payload, dict):
            return jsonify({"ok": False, "errors": {"form": "Invalid request."}}), 400
        status, body = handle_contact(payload)
        return jsonify(body), status

    @app.post("/contact")
    def contact_post():
        status, body = handle_contact(request.form.to_dict())
        return redirect(url_for("contact", status="sent" if body.get("ok") else "error") + "#form")

    # ---- data endpoints, CV, utilities ---------------------------------------
    @app.get("/api/skills")
    def api_skills():
        return jsonify(load_data("skills.json"))

    @app.get("/api/projects")
    def api_projects():
        return jsonify(load_data("projects.json"))

    @app.get("/api/research")
    def api_research():
        return jsonify(load_data("research.json"))

    @app.get("/download-cv")
    def download_cv():
        cv = static_root / app.config["CV_FILE"]
        if not cv.exists():
            return render_template("cv_missing.html", page="cv"), 404
        return send_from_directory(cv.parent, cv.name, as_attachment=True, download_name="Aabia_Khan_CV.pdf")

    @app.get("/healthz")
    def healthz():
        return {"status": "ok"}

    @app.get("/robots.txt")
    def robots():
        return app.response_class("User-agent: *\nAllow: /\n", mimetype="text/plain")

    # ---- errors and headers ---------------------------------------------------
    @app.errorhandler(404)
    def not_found(_err):
        return render_template("404.html", page="404"), 404

    @app.errorhandler(500)
    def server_error(_err):
        return render_template("404.html", page="404", server_error=True), 500

    @app.after_request
    def security_headers(resp):
        resp.headers.setdefault("X-Content-Type-Options", "nosniff")
        resp.headers.setdefault("X-Frame-Options", "SAMEORIGIN")
        resp.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
        resp.headers.setdefault("Permissions-Policy", "camera=(), microphone=(), geolocation=()")
        return resp

    # ---- CLI: read saved messages ---------------------------------------------
    @app.cli.command("messages")
    @click.option("--last", default=20, show_default=True, help="How many recent messages to show.")
    def show_messages(last: int):
        """Print messages saved by the contact form."""
        path = app.config["MESSAGES_FILE"]
        if not Path(path).exists():
            click.echo("No messages yet.")
            return
        lines = Path(path).read_text(encoding="utf-8").splitlines()[-last:]
        for line in lines:
            m = json.loads(line)
            click.echo(f"\n[{m['received']}] {m['name']} <{m['email']}> ({m['reason']})")
            if m.get("subject"):
                click.echo(f"Subject: {m['subject']}")
            click.echo(m["message"])

    return app


app = create_app()

if __name__ == "__main__":
    app.run(debug=True, port=5000)
