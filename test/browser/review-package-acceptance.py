#!/usr/bin/env python3
"""Capture the real ReviewPackage screen using only a local, permission-safe bridge fixture."""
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
EVIDENCE_DIR = Path(os.environ.get('ANDON_EVIDENCE_DIR', str(REPO / 'artifacts' / 'review-package'))).expanduser()
NODE = Path(os.environ.get('ANDON_NODE', shutil.which("node") or "node"))
VITE_JS = REPO / 'static/frontend/node_modules/vite/bin/vite.js'
VITE_CONFIG = REPO / 'test/browser/review-package-vite.config.ts'
CHROMIUM = os.environ.get('ANDON_CHROMIUM', '/usr/bin/chromium')
BASE_URL = 'http://127.0.0.1:4174/test/browser/review-package-index.html'


def wait_for_port() -> None:
    deadline = time.monotonic() + 10
    while time.monotonic() < deadline:
        try:
            with socket.create_connection(('127.0.0.1', 4174), timeout=0.25):
                return
        except OSError:
            time.sleep(0.1)
    raise RuntimeError('Vite did not open 127.0.0.1:4174')


def main() -> int:
    EVIDENCE_DIR.mkdir(parents=True, exist_ok=True)
    log_path = EVIDENCE_DIR / 'review-package-vite.log'
    results: dict[str, object] = {'screenshots': [], 'checks': [], 'externalRequests': [], 'consoleErrors': [], 'pageErrors': []}
    server = None
    with log_path.open('w', encoding='utf-8') as log:
        server = subprocess.Popen([str(NODE), str(VITE_JS), '--config', str(VITE_CONFIG), '--host', '127.0.0.1', '--port', '4174', '--strictPort'], cwd=REPO, stdout=log, stderr=subprocess.STDOUT, text=True, env={**os.environ, 'NODE_ENV': 'test'})
        try:
            wait_for_port()
            with sync_playwright() as playwright:
                browser = playwright.chromium.launch(executable_path=CHROMIUM, headless=True, args=['--no-sandbox'])
                try:
                    for mode in ('gap', 'unknown', 'incomplete'):
                        page = browser.new_page(viewport={'width': 1440, 'height': 1300}, device_scale_factor=1)
                        page.on('request', lambda request: results['externalRequests'].append(request.url) if urlparse(request.url).hostname not in {'127.0.0.1', 'localhost'} else None)
                        page.on('console', lambda message: results['consoleErrors'].append({'type': message.type, 'text': message.text}) if message.type == 'error' else None)
                        page.on('pageerror', lambda error: results['pageErrors'].append(str(error)))
                        page.goto(f'{BASE_URL}?fixture={mode}', wait_until='networkidle')
                        page.get_by_role('heading', name='Decision basis').wait_for(timeout=10000)
                        body = page.locator('body').inner_text()
                        dispatch_button = page.locator('button').filter(has_text='Approve & Dispatch')
                        results['checks'].append({'mode': mode, 'rendersActualScreen': page.locator('[aria-label="Review Package & Handoff Screen"]').count() == 1, 'showsDecisionBasis': 'Decision basis' in body, 'dispatchDisabled': dispatch_button.count() == 1 and dispatch_button.is_disabled(), 'dispatchEnabledOnlyForCurrentGap': (not dispatch_button.is_disabled()) if mode == 'gap' else dispatch_button.is_disabled(), 'hasExpectedStatus': ({'gap': 'PROSPECTIVE COVERAGE GAP', 'unknown': 'UNKNOWN COVERAGE STATUS', 'incomplete': 'RECORDED RESULT · EVIDENCE INCOMPLETE'}[mode] in body), 'explainsIncomplete': mode != 'incomplete' or 'findings do not establish a mismatch' in body, 'hasSourceDisclaimer': 'not authorization for physical work' in body.lower()})
                        screenshot = EVIDENCE_DIR / f'review-package-{mode}.png'
                        page.screenshot(path=str(screenshot), full_page=True)
                        results['screenshots'].append(str(screenshot))
                        page.close()
                finally:
                    browser.close()
        finally:
            server.terminate()
            try:
                server.wait(timeout=5)
            except subprocess.TimeoutExpired:
                server.kill()
                server.wait(timeout=5)
    results['passed'] = bool(results['checks']) and all(all(value for key, value in check.items() if key not in {'mode', 'dispatchDisabled'}) for check in results['checks']) and not results['externalRequests'] and not results['consoleErrors'] and not results['pageErrors']
    result_path = EVIDENCE_DIR / 'review-package-browser-results.json'
    result_path.write_text(json.dumps(results, indent=2) + '\n', encoding='utf-8')
    print(json.dumps(results, indent=2))
    return 0 if results['passed'] else 1


if __name__ == '__main__':
    raise SystemExit(main())
