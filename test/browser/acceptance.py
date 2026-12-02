#!/usr/bin/env python3
"""Browser-level acceptance check for the real ANDON ChangeLens React component.

This runner owns an ephemeral Vite process and uses only the local test fixture.
It never connects to Forge, Jira, Confluence, or an external server.
"""

from __future__ import annotations

import json
import os
import shutil
import re
import socket
import subprocess
import sys
import time
from pathlib import Path
from typing import Any
from urllib.parse import urlparse

from playwright.sync_api import Page, TimeoutError as PlaywrightTimeoutError, sync_playwright


REPO = Path(__file__).resolve().parents[2]
EVIDENCE_DIR = Path(os.environ.get("ANDON_EVIDENCE_DIR", str(REPO / "artifacts/browser"))).expanduser()
RESULT_PATH = EVIDENCE_DIR / "browser-results.json"
SCREENSHOT_PATH = EVIDENCE_DIR / "reviewer.png"
VITE_CONFIG = REPO / "test/browser/vite.config.ts"
NODE = Path(os.environ.get("ANDON_NODE", shutil.which("node") or "node"))
VITE_JS = REPO / "static/frontend/node_modules/vite/bin/vite.js"
CHROMIUM = os.environ.get("ANDON_CHROMIUM", "/usr/bin/chromium")
BASE_URL = "http://127.0.0.1:4173/test/browser/index.html"


class AcceptanceRun:
    def __init__(self) -> None:
        self.checks: list[dict[str, Any]] = []
        self.failures: list[str] = []
        self.console_errors: list[dict[str, str]] = []
        self.page_errors: list[dict[str, str]] = []
        self.external_requests: list[str] = []
        self.server_log = EVIDENCE_DIR / "browser-vite.log"

    def check(self, name: str, condition: bool, detail: str) -> None:
        outcome = {"name": name, "passed": bool(condition), "detail": detail}
        self.checks.append(outcome)
        if not condition:
            self.failures.append(f"{name}: {detail}")

    def attach_browser_observers(self, page: Page) -> None:
        page.on(
            "console",
            lambda message: self.console_errors.append(
                {"type": message.type, "text": message.text, "url": message.location.get("url", "")}
            )
            if message.type == "error"
            else None,
        )
        page.on(
            "pageerror",
            lambda error: self.page_errors.append({"text": str(error), "url": page.url}),
        )
        page.on(
            "request",
            lambda request: self.external_requests.append(request.url)
            if urlparse(request.url).hostname not in {"127.0.0.1", "localhost"}
            else None,
        )

    def open_and_wait(self, page: Page, fixture: str) -> None:
        page.goto(f"{BASE_URL}?fixture={fixture}", wait_until="networkidle")
        page.wait_for_selector('[aria-label="Robotics evidence dashboard"]', state="attached")
        page.wait_for_function(
            "() => document.querySelector('[aria-label=\"Robotics evidence dashboard\"]')?.getAttribute('aria-busy') === 'false'",
            timeout=10_000,
        )

    @staticmethod
    def body_text(page: Page) -> str:
        return page.locator("body").inner_text()

    @staticmethod
    def selected_id(page: Page) -> str:
        return page.locator('[data-testid="fixture-selected-candidate"]').inner_text()

    def run_gap_desktop(self, browser: Any) -> None:
        page = browser.new_page(viewport={"width": 1440, "height": 1100}, device_scale_factor=1)
        self.attach_browser_observers(page)
        self.open_and_wait(page, "gap")
        body = self.body_text(page)
        self.check("desktop renders real dashboard", page.locator('[aria-label="Robotics evidence dashboard"]').count() == 1, "ChangeLens dashboard landmark is present")
        self.check("desktop renders revised reviewer card", "Proposed condition is outside the baseline" in body, "ReviewerVerdictCard gap title is visible")
        self.check("desktop renders genuine Aisle 7 case", "Aisle 7" in body and "RB-07" in body, "Synthetic anonymous fixture data is visible in production UI")
        self.check("desktop exposes grounded gap state", page.locator(".hf-verdict-card--crit").count() == 1, "Reviewer verdict card uses critical gap tone")

        page.locator("button.hf-device").filter(has_text="RB-08").click()
        self.check(
            "candidate selection updates production device state",
            page.locator("button.hf-device").filter(has_text="RB-08").get_attribute("aria-pressed") == "true",
            "RB-08 device row is aria-pressed after selection",
        )
        page.locator("button.hf-device").filter(has_text="RB-07").click()
        self.check(
            "candidate selection returns to gap row",
            page.locator("button.hf-device").filter(has_text="RB-07").get_attribute("aria-pressed") == "true",
            "RB-07 device row is aria-pressed after selection",
        )

        page.get_by_role("button", name=re.compile(r"Run change check")).click()
        page.wait_for_function("() => document.body.innerText.includes('Verified baseline quote')", timeout=10_000)
        page.wait_for_function("() => document.querySelector('[aria-label=\"Robotics evidence dashboard\"]')?.getAttribute('aria-busy') === 'false'", timeout=10_000)
        page.wait_for_function("() => { const button = document.querySelector('.hf-ai-btn'); return !!button && !button.disabled && button.textContent?.includes('Run change check'); }", timeout=10_000)
        self.check("real discovery interaction updates evidence trace", "Verified baseline quote · 2 linked pages" in self.body_text(page), "run change check populated the production reviewer source label")
        self.check("real discovery interaction keeps gap verdict", page.locator(".hf-verdict-card__state").inner_text() == "GAP", "production verdict remains GAP after trace refresh")

        page.screenshot(path=str(SCREENSHOT_PATH), full_page=False)
        self.check("reviewer evidence screenshot captured", SCREENSHOT_PATH.exists() and SCREENSHOT_PATH.stat().st_size > 20_000, str(SCREENSHOT_PATH))

        page.get_by_role("button", name="Inspect evidence before review").click()
        self.check(
            "inspect action selects the production candidate",
            self.selected_id(page) == "fixture-aisle-7-surface-finish",
            f"inspect callback id={self.selected_id(page)!r}",
        )
        page.close()

    def run_gap_narrow(self, browser: Any) -> None:
        page = browser.new_page(viewport={"width": 700, "height": 1000}, device_scale_factor=1)
        self.attach_browser_observers(page)
        self.open_and_wait(page, "gap")
        self.check("narrow Jira panel renders reviewer card", page.locator(".hf-verdict-card").count() == 1, "single production reviewer card is present")
        direction = page.locator(".hf-verdict-card__body").evaluate("element => getComputedStyle(element).flexDirection")
        self.check("narrow Jira panel stacks reviewer action", direction == "column", f"computed reviewer body flex-direction={direction!r}")
        action_box = page.get_by_role("button", name="Inspect evidence before review").bounding_box()
        within_viewport = bool(action_box and action_box["x"] >= 0 and action_box["x"] + action_box["width"] <= 700)
        self.check("narrow reviewer action stays inside panel", within_viewport, f"action bounding box={action_box}")
        body_width = page.evaluate("() => document.documentElement.scrollWidth")
        self.check("narrow Jira panel avoids page overflow", body_width <= 702, f"document scrollWidth={body_width}px at 700px viewport")
        page.close()

    def run_retry_narrow(self, browser: Any) -> None:
        page = browser.new_page(viewport={"width": 700, "height": 1000}, device_scale_factor=1)
        self.attach_browser_observers(page)
        self.open_and_wait(page, "retry")
        initial = self.body_text(page)
        self.check("error state is rendered by production component", "Evidence connection failed" in initial and "Retry" in initial, "real useDiscovery error state exposes Retry")
        page.locator(".hf-toast--crit").get_by_role("button", name="Retry", exact=True).click()
        page.locator(".hf-verdict-card--unknown").wait_for(timeout=10_000)
        page.wait_for_function("() => document.querySelector('.hf-verdict-card__state')?.textContent?.trim() === 'MISSING'", timeout=10_000)
        page.wait_for_function("() => document.querySelector('[aria-label=\"Robotics evidence dashboard\"]')?.getAttribute('aria-busy') === 'false'", timeout=10_000)
        recovered = self.body_text(page)
        self.check("retry clears connection error", "Evidence connection failed" not in recovered, "retry returned to a non-error render")
        recovered_lower = recovered.lower()
        self.check("missing evidence state is explicit", "no candidate returned" in recovered_lower and "no candidate to compare" in recovered_lower, "ReviewerVerdictCard distinguishes missing candidate from unknown coverage")
        page.locator(".hf-ai-btn").click()
        page.wait_for_function("() => document.querySelector('[aria-label=\"Robotics evidence dashboard\"]')?.getAttribute('aria-busy') === 'false'", timeout=10_000)
        page.wait_for_function("() => document.querySelector('.hf-verdict-card__state')?.textContent?.trim() === 'MISSING'", timeout=10_000)
        self.check("missing-evidence interaction remains recoverable", "no candidate returned" in self.body_text(page).lower(), "run change check completes without fabricating a candidate")
        body_width = page.evaluate("() => document.documentElement.scrollWidth")
        self.check("narrow error/retry layout avoids page overflow", body_width <= 702, f"document scrollWidth={body_width}px at 700px viewport")
        page.close()

    def result(self, server_returncode: int | None) -> dict[str, Any]:
        return {
            "passed": not self.failures and not self.console_errors and not self.page_errors and not self.external_requests and server_returncode in (None, 0, -15, 143),
            "checks": self.checks,
            "failures": self.failures,
            "consoleErrors": self.console_errors,
            "pageErrors": self.page_errors,
            "externalRequests": self.external_requests,
            "screenshot": str(SCREENSHOT_PATH),
            "fixture": "test/browser/index.html",
            "productionComponent": "static/frontend/src/screens/ChangeLens.tsx -> ReviewerVerdictCard.tsx",
            "serverLog": str(self.server_log),
        }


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
    if not NODE.exists():
        raise RuntimeError(f"Node 24 binary not found: {NODE}")
    if not VITE_JS.exists():
        raise RuntimeError(f"Vite binary not found: {VITE_JS}")
    if not Path(CHROMIUM).exists():
        raise RuntimeError(f"Chromium executable not found: {CHROMIUM}")

    result: dict[str, Any]
    server: subprocess.Popen[str] | None = None
    server_returncode: int | None = None
    run = AcceptanceRun()
    with open(run.server_log, "w", encoding="utf-8") as log:
        server = subprocess.Popen(
            [str(NODE), str(VITE_JS), "--config", str(VITE_CONFIG), "--host", "127.0.0.1", "--port", "4173", "--strictPort"],
            cwd=REPO,
            stdout=log,
            stderr=subprocess.STDOUT,
            text=True,
            env={**os.environ, "NODE_ENV": "test"},
        )
        try:
            wait_for_port("127.0.0.1", 4173)
            with sync_playwright() as playwright:
                browser = playwright.chromium.launch(executable_path=CHROMIUM, headless=True, args=["--no-sandbox"])
                try:
                    run.run_gap_desktop(browser)
                    run.run_gap_narrow(browser)
                    run.run_retry_narrow(browser)
                finally:
                    browser.close()
        except (AssertionError, PlaywrightTimeoutError, Exception) as error:  # noqa: BLE001 - preserve evidence on any browser failure
            run.failures.append(f"runner exception: {type(error).__name__}: {error}")
        finally:
            server.terminate()
            try:
                server.wait(timeout=5)
            except subprocess.TimeoutExpired:
                server.kill()
                server.wait(timeout=5)
            server_returncode = server.returncode

    result = run.result(server_returncode)
    RESULT_PATH.write_text(json.dumps(result, indent=2) + "\n", encoding="utf-8")
    print(json.dumps(result, indent=2))
    return 0 if result["passed"] else 1


if __name__ == "__main__":
    sys.exit(main())
