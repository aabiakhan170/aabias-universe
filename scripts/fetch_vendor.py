"""Download Three.js and GSAP into static/vendor so the site doesn't depend on a CDN.

    python scripts/fetch_vendor.py

The site works without this (it falls back to the CDN). Run it if you want the 3D
to work offline or you're behind a firewall that blocks jsdelivr / cdnjs.
"""
import sys
import urllib.request
from pathlib import Path

THREE = "0.160.0"
GSAP = "3.12.5"
ROOT = Path(__file__).resolve().parent.parent / "static" / "vendor"

FILES = {
    ROOT / "three" / "three.module.js": f"https://cdn.jsdelivr.net/npm/three@{THREE}/build/three.module.js",
    ROOT / "three" / "addons" / "controls" / "OrbitControls.js": f"https://cdn.jsdelivr.net/npm/three@{THREE}/examples/jsm/controls/OrbitControls.js",
    ROOT / "gsap.min.js": f"https://cdnjs.cloudflare.com/ajax/libs/gsap/{GSAP}/gsap.min.js",
}


def main() -> int:
    for dest, url in FILES.items():
        dest.parent.mkdir(parents=True, exist_ok=True)
        print(f"{url}\n  -> {dest.relative_to(ROOT.parent.parent)}")
        try:
            with urllib.request.urlopen(url, timeout=60) as r:
                data = r.read()
        except Exception as exc:  # noqa: BLE001
            print(f"  FAILED: {exc}")
            return 1
        if len(data) < 1000:
            print("  FAILED: response looks too small")
            return 1
        dest.write_bytes(data)
    print("Done. Restart the server; the pages now load Three.js and GSAP from /static/vendor.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
