# AABIA'S UNIVERSE

A 3D interactive portfolio for Aabia Khan. Six planets, each one a section of the portfolio:

| # | Planet | Section |
|---|--------|---------|
| 01 | Earth | About |
| 02 | Mathora | Mathematics, with four playable demos |
| 03 | Neuron | Machine learning and Python, as a skills constellation |
| 04 | The Observatory | Research, with a dashboard and case studies |
| 05 | Orbit | Projects, as case studies |
| 06 | The Signal | Contact, with a working form |

Built with Flask, Three.js, GSAP and plain HTML/CSS/JS. No build step.

If the browser has no WebGL, or the visitor picks "Simple view", every page still works as a normal site.

---

## Run it on your computer

You need Python 3.10 or newer.

```bash
cd aabia-portfolio
python -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\activate
pip install -r requirements.txt
python app.py                      # then open http://127.0.0.1:5000
```

Three.js and GSAP load from a CDN by default, so you need internet the first time. To make the 3D work offline too:

```bash
python scripts/fetch_vendor.py
```

That saves local copies into `static/vendor/`, and the site uses them automatically.

## Folder map

```
app.py            Flask app: routes, contact form backend, security headers
config.py         Settings (reads environment variables)
data/*.json       ALL the content. Edit these, not the HTML.
templates/        Jinja pages
static/css/       style.css (tokens, themes) + one file per area
static/js/        main.js (entry), universe.js (home), planets.js (planet pages),
                  labs.js (maths demos), space.js (3D helpers), interactions.js, navigation.js, animations.js
static/documents/ Aabia_Khan_CV.pdf (the Download CV button)
tests/            pytest for the server, a Node test for the maths demos
```

## Editing your content

Everything on the site comes from `data/`:

- `about.json`: your statement, education, certificate, interests
- `projects.json`: the six project case studies
- `research.json`: research interests, questions, dashboard numbers, studies
- `skills.json`: the skills constellation (no percentages, on purpose)
- `mathematics.json`: the six areas of maths and where you used them
- `planets.json`: planet names and one-line blurbs

Anything written as `"To be added: ..."` shows on the site as `Coming: ...`. Replace it with the real text and the label goes away. Search for `To be added` to see what's left.

**Before you publish, please fill in:**

1. `"repo"` for each project in `data/projects.json` (your GitHub link, one per project). Empty ones simply don't show a button.
2. The results and "what I'd do differently" lines marked `To be added`. The site never invents numbers, so these stay as "Coming" until you write them.
3. A verification link for the NITSEP certificate in `data/about.json`, if you have one.
4. Read your personal statement in `data/about.json`. It was written for you, so change anything that doesn't sound like you.

To swap the CV, replace `static/documents/Aabia_Khan_CV.pdf` (same filename).

## The contact form

Messages are always saved to `data/messages.jsonl` (one JSON object per line). Read them with:

```bash
flask --app app messages
```

To also get them by email, set these environment variables (copy `.env.example`):

```
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your.address@gmail.com
SMTP_PASSWORD=<a Gmail App Password>
```

For Gmail, turn on 2-step verification and create an **App Password**. Your normal password won't work.

The form has a hidden honeypot field and a limit of 5 messages per visitor per hour.

## Deploy it (GitHub + Render)

Render's free tier is the easiest option for a Flask site.

**1. Put the code on GitHub**

```bash
git init
git add .
git commit -m "AABIA'S UNIVERSE"
git branch -M main
git remote add origin https://github.com/<your-username>/aabias-universe.git
git push -u origin main
```

`.gitignore` already keeps `data/messages.jsonl` and `.env` out of the repo.

**2. Create the service on Render**

1. Sign in at render.com with GitHub.
2. New → **Blueprint** → pick the repo. Render reads `render.yaml` and sets everything up.
3. When asked, fill in `SMTP_USER` and `SMTP_PASSWORD` (or leave them blank to skip email).
4. Wait for the first deploy. Your site is live at `https://aabias-universe.onrender.com` (or similar).

Manual setup also works: New → Web Service, build command `pip install -r requirements.txt`, start command `gunicorn app:app`, and add `TRUST_PROXY=1` plus a `SECRET_KEY`.

**Two things to know about the free tier**

- The site sleeps after about 15 minutes with no visitors, and the first visit afterwards takes around 30 seconds. Fine for a portfolio, but worth knowing before you hand someone the link in an interview.
- The disk is wiped on every deploy and restart. That means `data/messages.jsonl` does **not** last there. **Set up SMTP on Render** so every message reaches your inbox.

## Tests

```bash
pip install pytest
python -m pytest tests          # routes, contact form, honeypot, rate limit, no phone/CGPA leaks
node tests/labs.test.mjs        # SVD, least squares and p-values, gradient descent, central differences, Fourier
node tests/nn.test.mjs          # neural network: backprop vs finite differences, learns all four datasets
```

## Controls and small secrets

- Drag to orbit, hover for a card, click a planet to dock it, use the "Enter planet" button (or click it again) to go in.
- Keys: `1`–`6` jump to a planet, `H` goes home, `Esc` goes back.
- The satellite gives hints and sets small missions. There's a seventh planet to find.
- The opening animation plays on your first visit only. To watch it again, open `http://127.0.0.1:5000/?intro`.
- Your passport (the ticket icon in the header) stamps each planet you visit. Missions are saved in your browser.
- Sound is off by default. The speaker icon turns on a soft ambient pad and small blips (all generated in code).
- On Neuron, a neural network trains live in your browser (`static/js/nn.js`, written from scratch). On Mathora, you can draw a shape and watch it rebuilt from circles with a Fourier transform.
- The sun icon switches light and dark. The planet icon turns the 3D off and on.

## Browser support

Current Chrome, Edge, Firefox and Safari, on desktop and phones. Respects "reduce motion". The 3D is switched off automatically on devices without WebGL.
