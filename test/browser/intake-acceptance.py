#!/usr/bin/env python3
"""Acceptance runner for the real NeedsReviewInbox component on port 4176.

The fixture mocks only its reader/source-open boundary. It exercises the actual
component rendering for opt-in off, permission-filtered rows, source opening,
pending/checked-unknown lifecycle, and changed-row reset to pending.
"""
from __future__ import annotations

import json
import os
import shutil
import socket
import subprocess
import time
from pathlib import Path
from urllib.parse import urlparse

from playwright.sync_api import sync_playwright

REPO = Path(__file__).resolve().parents[2]
EVIDENCE_DIR = Path(os.environ.get("ANDON_INTAKE_EVIDENCE_DIR", str(REPO / "artifacts" / "intake-acceptance")))
NODE = Path(os.environ.get("ANDON_NODE", shutil.which("node") or "node"))
VITE_JS = REPO / "static/frontend/node_modules/vite/bin/vite.js"
VITE_CONFIG = REPO / "test/browser/intake-vite.config.ts"
CHROMIUM = os.environ.get("ANDON_CHROMIUM", "/usr/bin/chromium")
BASE_URL = "http://127.0.0.1:4176/test/browser/intake.html"


def wait_for_port(host: str, port: int, timeout: float = 10.0) -> None:
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        try:
            with socket.create_connection((host, port), timeout=0.25):
                return
        except OSError:
            time.sleep(0.1)
    raise RuntimeError(f"Vite did not open {host}:{port} within {timeout}s")


def main() -> int:
    EVIDENCE_DIR.mkdir(parents=True, exist_ok=True)
    server_log = EVIDENCE_DIR / "intake-vite.log"
    receipt_path = EVIDENCE_DIR / "intake-acceptance-receipt.json"
    checks: list[dict[str, object]] = []
    external_requests: list[str] = []
    console_errors: list[str] = []
    page_errors: list[str] = []
    server: subprocess.Popen[str] | None = None

    def record(name: str, passed: bool, detail: str) -> None:
        checks.append({"name": name, "passed": passed, "detail": detail})

    with server_log.open("w", encoding="utf-8") as log:
        server = subprocess.Popen(
            [str(NODE), str(VITE_JS), "--config", str(VITE_CONFIG), "--host", "127.0.0.1", "--port", "4176", "--strictPort"],
            cwd=REPO,
            stdout=log,
            stderr=subprocess.STDOUT,
            text=True,
            env={**os.environ, "NODE_ENV": "test", "PATH": f"{NODE.parent}:{os.environ.get('PATH', '')}"},
        )
        try:
            wait_for_port("127.0.0.1", 4176)
            with sync_playwright() as playwright:
                browser = playwright.chromium.launch(executable_path=CHROMIUM, headless=True, args=["--no-sandbox"])
                page = browser.new_page(viewport={"width": 1280, "height": 900}, device_scale_factor=1)
                page.on("console", lambda message: console_errors.append(message.text) if message.type == "error" else None)
                page.on("pageerror", lambda error: page_errors.append(str(error)))
                page.on("request", lambda request: external_requests.append(request.url) if urlparse(request.url).hostname not in {"127.0.0.1", "localhost"} else None)

                page.goto(f"{BASE_URL}?mode=off", wait_until="networkidle")
                page.get_by_role("heading", name="Needs review").wait_for()
                record("opt-in default-off state renders", "Intake is off." in page.locator("body").inner_text(), "empty configured project returns the fail-closed inbox state")

                page.goto(f"{BASE_URL}?mode=filtered", wait_until="networkidle")
                body = page.locator("body").inner_text()
                record("permission-filtered response renders only accessible issue", "FAC-104" in body and "FAC-103" not in body, "inaccessible row is absent from the reader response fixture")
                page.get_by_role("button", name="Open source issue").click()
                page.get_by_test_id("opened-source").wait_for()
                record("Open source issue action routes the visible row", page.get_by_test_id("opened-source").inner_text() == "Opened source issue: FAC-104", "source issue action is exposed without an assessment claim")

                page.goto(f"{BASE_URL}?mode=pending", wait_until="networkidle")
                body = page.locator("body").inner_text().upper()
                record("pending and checked-unknown lifecycle states render", "AWAITING CHECK" in body and "CHECKED · UNKNOWN" in body, "actual component distinguishes lifecycle states")

                page.goto(f"{BASE_URL}?mode=reset", wait_until="networkidle")
                body = page.locator("body").inner_text().upper()
                record("changed-row reset state renders pending", "AWAITING CHECK" in body and "CHECKED · UNKNOWN" not in body, "newer changed intake is awaiting a fresh issue-context check")
                browser.close()
        except Exception as error:  # noqa: BLE001
            record("runner completed", False, f"{type(error).__name__}: {error}")
        finally:
            server.terminate()
            try:
                server.wait(timeout=5)
            except subprocess.TimeoutExpired:
                server.kill()
                server.wait(timeout=5)

    receipt = {
        "passed": all(bool(item["passed"]) for item in checks) and not console_errors and not page_errors and not external_requests,
        "checks": checks,
        "consoleErrors": console_errors,
        "pageErrors": page_errors,
        "externalRequests": external_requests,
        "fixture": "test/browser/intake.html",
        "component": "static/frontend/src/components/NeedsReviewInbox.tsx",
        "port": 4176,
        "serverLog": str(server_log),
        "limitation": "The reader and source-open boundaries are fixture-local; backend authorization and lifecycle guards are covered by focused Jest tests.",
    }
    receipt_path.write_text(json.dumps(receipt, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(receipt, indent=2))
    return 0 if receipt["passed"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
