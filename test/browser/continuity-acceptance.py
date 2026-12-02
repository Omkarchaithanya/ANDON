#!/usr/bin/env python3
"""Real-App continuity workflow on an isolated local bridge fixture (port 4177)."""
from __future__ import annotations
import json
import os
import shutil
import socket
import subprocess
import time
from pathlib import Path
import re
from playwright.sync_api import sync_playwright

REPO = Path(__file__).resolve().parents[2]
EVIDENCE_DIR = Path(os.environ.get('ANDON_CONTINUITY_EVIDENCE_DIR', str(REPO / 'artifacts' / 'continuity')))
NODE = Path(os.environ.get('ANDON_NODE', shutil.which('node') or 'node'))
VITE_JS = REPO / 'static/frontend/node_modules/vite/bin/vite.js'
VITE_CONFIG = REPO / 'test/browser/continuity-vite.config.ts'
CHROMIUM = os.environ.get('ANDON_CHROMIUM', '/usr/bin/chromium')
BASE_URL = 'http://127.0.0.1:4177/test/browser/continuity-index.html'

def wait_for_port() -> None:
    deadline = time.monotonic() + 10
    while time.monotonic() < deadline:
        try:
            with socket.create_connection(('127.0.0.1', 4177), timeout=0.25):
                return
        except OSError:
            time.sleep(0.1)
    raise RuntimeError('Vite did not open 127.0.0.1:4177')

def main() -> int:
    EVIDENCE_DIR.mkdir(parents=True, exist_ok=True)
    checks: list[dict[str, object]] = []
    errors: list[str] = []
    def check(name: str, ok: bool, detail: str) -> None:
        checks.append({'name': name, 'passed': ok, 'detail': detail})
        if not ok: errors.append(f'{name}: {detail}')
    server = None
    log_path = EVIDENCE_DIR / 'continuity-vite.log'
    with log_path.open('w', encoding='utf-8') as log:
        server = subprocess.Popen([str(NODE), str(VITE_JS), '--config', str(VITE_CONFIG), '--host', '127.0.0.1', '--port', '4177', '--strictPort'], cwd=REPO, stdout=log, stderr=subprocess.STDOUT, text=True, env={**os.environ, 'NODE_ENV': 'test'})
        try:
            wait_for_port()
            with sync_playwright() as playwright:
                browser = playwright.chromium.launch(executable_path=CHROMIUM, headless=True, args=['--no-sandbox'])
                page = browser.new_page(viewport={'width': 1440, 'height': 1200})
                page_errors: list[str] = []
                console_errors: list[str] = []
                page.on('pageerror', lambda error: page_errors.append(str(error)))
                page.on('console', lambda message: console_errors.append(message.text) if message.type == 'error' else None)
                page.goto(BASE_URL, wait_until='networkidle')
                page.get_by_role('button', name='History').click()
                page.get_by_role('button', name='Open review package').wait_for(timeout=10_000)
                body = page.locator('body').inner_text()
                check('global history renders original request', 'OPS-4177' in body, 'history row uses the authorized original Jira key')
                check('missing due date is explicit', 'No date recorded' in body, 'no source date is not invented')
                page.get_by_role('button', name='Open review package').click()
                page.get_by_role('heading', name='Deterministic Coverage Evaluation & Engineering Handoff').wait_for(timeout=10_000)
                check('history reopens actual review package', page.locator('[aria-label="Review Package & Handoff Screen"]').count() == 1, 'real App mounted the package after a server-backed reopen')
                page.reload(wait_until='networkidle')
                page.get_by_role('heading', name='Deterministic Coverage Evaluation & Engineering Handoff').wait_for(timeout=10_000)
                check('host history restores package after reload', page.locator('[aria-label="Review Package & Handoff Screen"]').count() == 1, 'view.createHistory locator restored the review id; package was fetched again')
                check('reopen shows source receipt', page.locator('[aria-label="Authorized source receipt"]').count() == 1, 'package displays authorized receipt metadata')
                page.get_by_role('button', name='Open OPS-4177').click()
                page.get_by_role('button', name='Open Confluence Page 4177001').click()
                calls = page.evaluate('() => window.__continuity.getRouterCalls()')
                check('source controls use Forge router targets', any(c.get('target') == 'issue' and c.get('issueKey') == 'OPS-4177' for c in calls) and any(c.get('target') == 'contentView' and c.get('contentId') == '4177001' for c in calls), f'router calls={calls}')
                dispatch = page.get_by_role('button', name=re.compile(r'Approve & Dispatch Engineering Follow-up'))
                check('uncertain handoff cannot dispatch again', dispatch.is_disabled(), 'persisted uncertain state disables second creation')
                page.get_by_role('button', name='Check outcome (read-only)').click()
                page.wait_for_function("() => document.body.innerText.includes('No second Jira task will be created while this outcome is uncertain')", timeout=5_000)
                check('uncertain outcome exposes read-only check', 'No second Jira task will be created while this outcome is uncertain' in page.locator('body').inner_text(), 'UI states no second create while uncertain')
                check('fixture observed no create attempt', page.evaluate('() => window.__continuity.getApproveAttempts()') == 0, 'approveFollowup was never invoked')
                check('browser had no page errors', not page_errors, str(page_errors))
                check('browser had no console errors', not console_errors, str(console_errors))
                page.screenshot(path=str(EVIDENCE_DIR / 'continuity-review-package.png'), full_page=True)
                browser.close()
        except Exception as error:
            check('continuity runner completed', False, f'{type(error).__name__}: {error}')
        finally:
            if server is not None:
                server.terminate()
                try: server.wait(timeout=5)
                except subprocess.TimeoutExpired:
                    server.kill(); server.wait(timeout=5)
    receipt = {'passed': bool(checks) and not errors, 'checks': checks, 'errors': errors, 'fixture': str(VITE_CONFIG), 'port': 4177, 'screenshot': str(EVIDENCE_DIR / 'continuity-review-package.png'), 'serverLog': str(log_path)}
    (EVIDENCE_DIR / 'continuity-browser-results.json').write_text(json.dumps(receipt, indent=2) + '\n', encoding='utf-8')
    print(json.dumps(receipt, indent=2))
    return 0 if receipt['passed'] else 1

if __name__ == '__main__':
    raise SystemExit(main())
