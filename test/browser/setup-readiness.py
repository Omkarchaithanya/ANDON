#!/usr/bin/env python3
"""Chromium fixture for the real AdminSettingsView first-run readiness block.

The only mocked boundary is @forge/bridge. The fixture captures the blocked initial
state and the six-individual-checks-passed state after a user saves synthetic settings.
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
EVIDENCE_DIR = Path(os.environ.get("ANDON_SETUP_EVIDENCE_DIR", str(REPO / "artifacts" / "setup-readiness")))
NODE = Path(os.environ.get("ANDON_NODE", shutil.which("node") or "node"))
VITE_JS = REPO / "static/frontend/node_modules/vite/bin/vite.js"
VITE_CONFIG = REPO / "test/browser/setup-readiness-vite.config.ts"
CHROMIUM = os.environ.get("ANDON_CHROMIUM", "/usr/bin/chromium")
BASE_URL = "http://127.0.0.1:4174/test/browser/setup-readiness.html"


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
    server_log = EVIDENCE_DIR / "setup-readiness-vite.log"
    blocked_screenshot = EVIDENCE_DIR / "first-run-blocked.png"
    passed_screenshot = EVIDENCE_DIR / "first-run-checks-passed.png"
    receipt_path = EVIDENCE_DIR / "setup-readiness-receipt.json"
    server: subprocess.Popen[str] | None = None
    external_requests: list[str] = []
    console_errors: list[str] = []
    page_errors: list[str] = []
    checks: list[dict[str, object]] = []

    def record(name: str, passed: bool, detail: str) -> None:
        checks.append({"name": name, "passed": passed, "detail": detail})

    with server_log.open("w", encoding="utf-8") as log:
        server = subprocess.Popen(
            [str(NODE), str(VITE_JS), "--config", str(VITE_CONFIG), "--host", "127.0.0.1", "--port", "4174", "--strictPort"],
            cwd=REPO,
            stdout=log,
            stderr=subprocess.STDOUT,
            text=True,
            env={**os.environ, "NODE_ENV": "test", "PATH": f"{NODE.parent}:{os.environ.get('PATH', '')}"},
        )
        try:
            wait_for_port("127.0.0.1", 4174)
            with sync_playwright() as playwright:
                browser = playwright.chromium.launch(executable_path=CHROMIUM, headless=True, args=["--no-sandbox"])
                page = browser.new_page(viewport={"width": 1280, "height": 1100}, device_scale_factor=1)
                page.on("console", lambda message: console_errors.append(message.text) if message.type == "error" else None)
                page.on("pageerror", lambda error: page_errors.append(str(error)))
                page.on("request", lambda request: external_requests.append(request.url) if urlparse(request.url).hostname not in {"127.0.0.1", "localhost"} else None)
                page.goto(BASE_URL, wait_until="networkidle")
                page.get_by_role("heading", name="First-run readiness").wait_for()
                record("blocked state is visible on first load", page.get_by_text("NOT READY", exact=True).count() == 1, "AdminSettingsView starts fail-closed with incomplete saved configuration")
                record("live check is blocked until configuration is saved", page.get_by_role("button", name="Check live integrations").is_disabled(), "no diagnostic call is possible before save")
                page.screenshot(path=str(blocked_screenshot), full_page=True)

                page.locator("#andon-siteRegistryId").fill("730001")
                page.locator("#andon-projectKey").fill("OPSDEMO")
                page.get_by_role("button", name="Save Settings").click()
                page.get_by_role("button", name="Check live integrations").wait_for(state="attached")
                page.get_by_role("button", name="Check live integrations").click()
                page.locator("#andon-projectKey").fill("OPSRACE")
                page.get_by_role("button", name="Save Settings").click()
                page.get_by_text("Configuration saved successfully to Forge secure storage.").wait_for(timeout=2_000)
                page.wait_for_function(
                    "() => !document.querySelector('[aria-label=\"System Administration View\"] [aria-busy=\"true\"]')",
                    timeout=5_000,
                )
                stale_body = page.locator("body").inner_text()
                record(
                    "stale diagnostics response is discarded after edit and save",
                    "NOT READY" in stale_body and "READY TO PROCEED" not in stale_body and "Unverified" in stale_body,
                    "an old in-flight response cannot make the newly saved settings appear ready",
                )
                page.get_by_role("button", name="Check live integrations").click()
                page.get_by_text("READY TO PROCEED", exact=True).wait_for(timeout=10_000)
                body = page.locator("body").inner_text()
                record("checks-passed state is visible", "READY TO PROCEED" in body, "real AdminSettingsView reports readiness only after the user action")
                record("all six individual findings are visible", all(label in body for label in ["Saved configuration", "Database schema", "Registry source", "Teamwork Graph", "LLM model catalog", "Source-verified registration"]), "six named findings are rendered individually")
                record("source registration is visibly verified", "1 active registration has current, source-verified baseline evidence." in body, "registration evidence is not a dummy green aggregate")
                record("honest production limitation is visible", "not an external production installation" in body, "green diagnostics are scoped to current-user app responses")
                page.screenshot(path=str(passed_screenshot), full_page=True)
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
        "fixture": "test/browser/setup-readiness.html",
        "productionComponent": "static/frontend/src/screens/AdminSettingsView.tsx -> static/frontend/src/components/IntegrationDiagnostics.tsx",
        "screenshots": {"blocked": str(blocked_screenshot), "checksPassed": str(passed_screenshot)},
        "serverLog": str(server_log),
        "limitation": "The bridge is mocked; green checks demonstrate rendering and fail-closed UI behavior, not an external production installation or live Forge round trip.",
    }
    receipt_path.write_text(json.dumps(receipt, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(receipt, indent=2))
    return 0 if receipt["passed"] else 1


if __name__ == "__main__":
    raise SystemExit(main())
