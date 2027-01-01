#!/usr/bin/env python3
"""Echter Browser-Klicktest für worldeco gegen einen lokalen Vite-Preview-Server.

Alle /api-Aufrufe (Auth + Bestenliste) werden per Playwright-Route gemockt.
Es werden keine Produktivkonten angelegt und keine Cloud-KV-Einträge geschrieben.
"""
import json
import os
import signal
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PORT = int(os.environ.get("SMOKE_PORT", "5347"))
BASE_URL = f"http://127.0.0.1:{PORT}"
CHROME_FOR_TESTING = "/Applications/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing"

MOCK_USER = {
    "id": "mock-user-1",
    "username": "mock_regent",
    "displayName": "Mock Regent",
    "isGuest": False,
    "hasPassword": True,
}

CORS = {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "GET, POST, PATCH, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
}


def api_mock_handler(route):
    req = route.request
    url = req.url
    path = url.split("://", 1)[-1].split("/", 1)[-1].split("?")[0]
    path = "/" + path

    def send(status, body):
        route.fulfill(status=status, headers={**CORS, "Content-Type": "application/json"}, body=json.dumps(body))

    if req.method == "OPTIONS":
        route.fulfill(status=204, headers=CORS)
        return
    if path.startswith("/api/auth/password/"):
        send(200, {"token": "mock-bearer-token", "user": MOCK_USER})
        return
    if path == "/api/me":
        send(200, {"token": "mock-bearer-token", "user": MOCK_USER})
        return
    if path.startswith("/api/auth/"):
        send(200, {"ok": True})
        return
    if path == "/api/leaderboard" and req.method == "POST":
        body = req.post_data_json or {}
        rnd = body.get("completedRounds") or 1
        entry = {
            "rank": 1, "userId": "mock-user-1", "name": "Mock Regent", "username": "mock_regent",
            "guest": False, "score": 64, "lq": 15, "pol": 12, "env": 9, "completedRounds": rnd,
            "systemId": body.get("systemId", "usa"), "countryId": body.get("countryId", "kybernetien"),
            "status": "running", "statusLabel": f"Runde {rnd} · offen", "achievedAt": 1700000000000,
        }
        send(200, {
            "apiVersion": 1, "ok": True, "improved": True, "entry": entry, "rank": 1, "newPlayer": False, "uniquePlayers": 3,
            "boards": [
                {"board": "all", "label": "Gesamt", "improved": True, "rank": 1, "newPlayer": False, "uniquePlayers": 3, "entry": entry},
                {"board": entry["systemId"], "label": entry["systemId"], "improved": True, "rank": 1, "newPlayer": False, "uniquePlayers": 2, "entry": entry},
            ],
        })
        return
    if path == "/api/leaderboard":
        samples = [
            {"rank": 1, "userId": "u-a", "name": "Ada Beispiel", "username": "ada", "guest": False, "score": 88, "lq": 24, "pol": 21, "env": 6, "completedRounds": 12, "systemId": "eu", "countryId": "kybernetien", "status": "finished", "statusLabel": "Zielzustand", "achievedAt": 1700000000000},
            {"rank": 2, "userId": "u-b", "name": "Ben Beispiel", "username": "ben", "guest": False, "score": 77, "lq": 20, "pol": 15, "env": 9, "completedRounds": 12, "systemId": "usa", "countryId": "kybernetien", "status": "finished", "statusLabel": "12/12 Runden", "achievedAt": 1700000001000},
        ]
        send(200, {"apiVersion": 1, "board": "all", "label": "Gesamt", "entries": samples, "totalEntries": 2, "uniquePlayers": 2, "updatedAt": 1700000000000})
        return
    send(200, {})


def combined_router(route):
    req = route.request
    url = req.url
    host = url.split("://", 1)[-1].split("/", 1)[0]
    path_only = "/" + url.split("://", 1)[-1].split("/", 1)[1] if "/" in url.split("://", 1)[-1] else "/"
    if path_only.startswith("/api/"):
        api_mock_handler(route)
        return
    if not (host.startswith("127.0.0.1") or host.startswith("localhost")):
        route.abort("blockedbyclient")
        return
    route.continue_()


def attach_error_collectors(page):
    errors = []

    def on_console(msg):
        if msg.type != "error":
            return
        loc = msg.location or {}
        if str(loc.get("url", "")).endswith("/favicon.ico"):
            return
        errors.append(f"console.error: {msg.text}")

    page.on("pageerror", lambda exc: errors.append(f"pageerror: {exc}"))
    page.on("console", on_console)
    page.on("requestfailed", lambda req: errors.append(f"requestfailed: {req.url} ({req.failure})") if "favicon" not in req.url else None)
    return errors


def find_canvas_point(page):
    return page.evaluate("""() => {
      for (let y = 140; y < window.innerHeight - 120; y += 60) {
        for (let x = 120; x < window.innerWidth - 120; x += 60) {
          const el = document.elementFromPoint(x, y);
          if (el && el.id === 'world-canvas') return { x, y };
        }
      }
      return null;
    }""")


def handle_post_round_modals(page, screenshot_name=None):
    page.wait_for_function(
        "window.worldeco.game.completedRounds >= 1 && document.querySelector('#simulation-banner').hidden",
        timeout=15000,
    )
    # Warte kurz auf das geplante Öffnen des Berichts-Modals (setTimeout 240ms)
    page.wait_for_timeout(600)
    if page.locator("#continue-round-btn").count():
        rows = page.locator(".attr-details").count()
        assert rows == 8, f"Erwartet 8 Attributionszeilen im Jahresbericht, erhalten: {rows}"
        if screenshot_name:
            page.locator(".attr-details summary").first.click()
            page.wait_for_timeout(120)
            page.screenshot(path=f"/tmp/worldeco-screenshots/{screenshot_name}")
        page.locator("#continue-round-btn").click()
        page.wait_for_timeout(250)
    if page.locator(".event-modal").count():
        toggle = page.locator("#risk-preview-toggle")
        if toggle.count():
            toggle.check()
            assert page.locator(".risk-preview-mount:not([hidden])").count() >= 1
        choices = page.locator("[data-event-choice]:not([disabled])")
        assert choices.count() > 0, "Keine bezahlbare Ereignisoption verfügbar"
        choices.first.click()
        page.wait_for_timeout(250)


def run_desktop_system(browser, system_id, save_screenshots=False):
    context = browser.new_context(viewport={"width": 1440, "height": 900}, locale="de-DE")
    context.route("**/*", combined_router)
    page = context.new_page()
    errors = attach_error_collectors(page)
    try:
        page.goto(BASE_URL, wait_until="domcontentloaded")
        page.wait_for_selector("#auth-local", timeout=10000)
        assert page.title().startswith("worldeco"), page.title()
        assert page.locator(".brand-word").inner_text() == "worldeco"

        page.locator('[data-auth-mode="register"]').click()
        assert page.locator("#auth-display-wrap").is_visible()
        page.locator('[data-auth-mode="login"]').click()
        assert page.locator("#auth-passkey-login").is_visible()
        page.locator("#auth-local").click()

        page.wait_for_selector(f'[data-start-system="{system_id}"]', timeout=8000)
        assert page.locator("#intro-leaderboard-btn").count() == 1
        page.locator(f'[data-start-system="{system_id}"]').click()
        page.wait_for_function("window.worldeco && window.worldeco.started === true", timeout=8000)
        assert page.evaluate("window.worldeco.game.systemId") == system_id

        # Kamera-Zoom am freien Canvas-Punkt
        pt = find_canvas_point(page)
        assert pt is not None, "Kein freier Canvas-Punkt für Zoom-Test gefunden"
        z_before = page.evaluate("window.worldeco.world.cam.zoom")
        page.mouse.move(pt["x"], pt["y"])
        page.mouse.wheel(0, -500)
        page.wait_for_timeout(450)
        z_after = page.evaluate("window.worldeco.world.cam.zoom")
        assert z_after > z_before, f"Zoom nach Mausrad nicht erhöht: {z_before} -> {z_after}"

        # Terminalhalle + Cutaway-Umschalter
        page.locator("#airport-detail-btn").click()
        page.wait_for_timeout(500)
        assert page.locator("#building-card").is_visible()
        page.locator("#bc-close-btn").click()
        page.locator("#cutaway-btn").click()
        assert page.evaluate("window.worldeco.world.cutawayMode") == "open"
        page.locator("#cutaway-btn").click()
        page.locator("#cutaway-btn").click()
        assert page.evaluate("window.worldeco.world.cutawayMode") == "auto"

        # Kinoansicht und ein Kamerapreset
        page.locator("#cinema-btn").click()
        assert page.locator("body.cinema-mode").count() == 1
        assert page.locator("#cinema-bar").is_visible()
        page.locator('[data-cinema-preset="0"]').click()
        page.keyboard.press("Escape")
        assert page.locator("body.cinema-mode").count() == 0

        # Bereichs-Popup vor Runde 1 (Fallback-Hinweis)
        page.evaluate("window.worldeco.openAreaModal(4)")
        page.wait_for_selector("#area-why-section")
        page.keyboard.press("Escape")
        page.wait_for_timeout(100)

        # Bestenliste mit Mock-Daten, kein Fehlerbanner
        page.locator("#leaderboard-btn").click()
        page.wait_for_selector(".leaderboard-modal .lb-table")
        assert page.locator(".lb-error-state").count() == 0
        assert page.locator(".lb-table tbody tr").count() == 2
        page.locator('[data-lb-board="eu"]').click()
        page.keyboard.press("Escape")
        page.wait_for_timeout(100)

        # Visual styles package (Modell / Atmosphaere / Winter) cycling and rendering
        seen_styles = []
        for _ in range(3):
            page.locator("#style-btn").click()
            page.wait_for_timeout(120)
            seen_styles.append(page.evaluate("window.worldeco.world.visualStyle"))
        assert set(seen_styles) == {"modell", "atmosphere", "winter"}, f"Style cycle failed: {seen_styles}"
        page.evaluate("window.worldeco.setVisualStyle('winter')")
        page.wait_for_timeout(1600)
        active_tracks = page.evaluate("window.worldeco.world.trackPool.filter(t => t.age < t.maxAge).length")
        assert active_tracks > 0, f"No tire tracks stamped in winter mode: {active_tracks}"
        page.evaluate("window.worldeco.setVisualStyle('atmosphere')")
        assert page.locator("#style-mode-label").inner_text() == "Atmos"

        # Szenario-Anzeige für USA prüfen, danach wieder beenden
        page.locator("#open-countries-btn").click()
        page.wait_for_selector("#toggle-scenarios-btn")
        page.locator("#toggle-scenarios-btn").click()
        assert page.locator("#scenario-grid").is_visible()
        page.keyboard.press("Escape")
        page.wait_for_timeout(100)

        # KI-Berater (echter Web Worker im gebauten Bundle)
        page.locator("#advisor-btn").click(force=True) if page.locator("#advisor-btn").is_visible() else page.evaluate("window.worldeco.openAdvisorModal()")
        page.wait_for_selector("#apply-advisor-btn", timeout=10000)
        page.locator("#apply-advisor-btn").click()
        page.wait_for_timeout(150)
        budget_ok = page.evaluate("""() => {
          const g = window.worldeco.game;
          return Object.values(g.allocations).reduce((s, v) => s + Math.abs(v), 0) <= g.ap;
        }""")
        assert budget_ok, "Berater-Entwurf übersteigt Aktionspunkte"
        if page.locator("#reset-alloc-btn").is_enabled():
            page.locator("#reset-alloc-btn").click()

        # Manuelle Steuerung: 3 AP Sanierung investieren
        for _ in range(3):
            page.locator('[data-step-btn="0"][data-dir="1"]').click()

        # Haushalt verabschieden und überspringen
        page.locator("#simulate-btn").click()
        page.evaluate("() => { const b = document.querySelector('#skip-sim-btn'); if (b && !b.disabled) b.click(); }")
        handle_post_round_modals(page, screenshot_name="desktop-round-report-attribution.png" if system_id == "usa" else None)
        assert page.evaluate("window.worldeco.game.completedRounds") == 1
        assert page.evaluate("window.worldeco.game.lastAttribution.perArea.length") == 8

        # Warum-Button an Bereichszeile und Hervorhebung im Wirkungsnetz
        page.locator('[data-why-badge="4"]').click()
        page.wait_for_selector("#area-why-section .why-metric")
        page.locator("#why-network-highlight").click()
        page.wait_for_selector("#network-view:not([hidden])")
        assert page.locator("#network-svg [data-link]").count() > 0
        page.locator("#close-network-btn").click()

        # Speicherslots und Runden-Replay
        page.locator("#open-history-btn").click()
        page.wait_for_selector('#slot-grid [data-slot-save="1"]')
        page.locator('#slot-grid [data-slot-save="1"]').click()
        assert "Runde" in page.locator('#slot-grid [data-slot-card="1"]').inner_text()
        page.locator("#replay-open-btn").click()
        page.wait_for_selector("#replay-bar:not([hidden])")
        page.locator("#replay-next-btn").click()
        page.keyboard.press("Escape")
        assert page.locator("#replay-bar").is_hidden()

        # Szenario-Start direkt (Grüne Wende auf Europa-Modell) testen
        page.locator("#open-countries-btn").click()
        page.locator("#toggle-scenarios-btn").click()
        page.locator('[data-start-scenario="green-wende"]').click()
        page.wait_for_timeout(150)
        assert page.evaluate("window.worldeco.game.scenarioId") == "green-wende"
        assert page.locator("#scenario-bar").is_visible()

        if save_screenshots:
            out_dir = Path("/tmp/worldeco-screenshots")
            out_dir.mkdir(parents=True, exist_ok=True)
            page.evaluate("window.worldeco.game.scenarioId = null")
            page.reload(wait_until="domcontentloaded")
            page.wait_for_selector("#intro-modal, .intro-modal, [data-start-system='usa']", timeout=10000)
            # Nach Reload: lokalOnly Session geht direkt in openIntro ohne Auth-Gate
            assert page.locator(".auth-gate-modal").count() == 0
            page.locator('[data-start-system="usa"]').click()
            page.wait_for_timeout(900)
            page.screenshot(path=str(out_dir / "desktop-usa-macro-1440.png"))
            page.locator("#airport-detail-btn").click()
            page.wait_for_timeout(1200)
            page.screenshot(path=str(out_dir / "desktop-terminal-detail-1440.png"))
            page.evaluate("window.worldeco.openAreaModal(4)")
            page.wait_for_timeout(250)
            page.screenshot(path=str(out_dir / "desktop-area-modal-1440.png"))

        unexpected = [e for e in errors if "status of 401" not in e and "Unauthorized" not in e]
        assert not unexpected, f"Unerwartete Browserfehler ({system_id}): {unexpected}"
        print(f"[OK] Desktop Chromium {system_id}: Klicks, Zoom, Cutaway, Kino, Bestenliste, KI-Worker, 1 Runde, Attribution, Netz, Slots, Replay, Szenario")
    finally:
        context.close()


def run_login_and_reload(browser):
    context = browser.new_context(viewport={"width": 1280, "height": 820})
    context.route("**/*", combined_router)
    page = context.new_page()
    errors = attach_error_collectors(page)
    try:
        page.goto(BASE_URL, wait_until="domcontentloaded")
        page.wait_for_selector("#auth-username")
        page.locator("#auth-username").fill("mock_regent")
        page.locator("#auth-password").fill("geheim1234")
        page.locator("#auth-submit").click()
        page.wait_for_selector('[data-start-system="usa"]', timeout=8000)
        assert page.evaluate("window.worldeco.auth.snapshot().authenticated") is True

        # Reload: gültige Session darf kein Auth-Gate mehr voranstellen
        page.reload(wait_until="domcontentloaded")
        page.wait_for_selector('[data-start-system="usa"]', timeout=8000)
        assert page.locator(".auth-gate-modal").count() == 0, "Auth-Gate trotz gültiger Session nach Reload erschienen"
        assert page.evaluate("window.worldeco.auth.snapshot().user.displayName") == "Mock Regent"

        # ?login=1 erzwingt bewusst das Auth-Gate
        page.goto(f"{BASE_URL}/?login=1", wait_until="domcontentloaded")
        page.wait_for_selector(".auth-gate-modal", timeout=8000)
        unexpected = [e for e in errors if "status of 401" not in e and "Unauthorized" not in e]
        assert not unexpected, f"Browserfehler im Login-Test: {unexpected}"
        print("[OK] Mock-Login, Session-Auto-Continue nach Reload und expliziter ?login=1-Zwang")
    finally:
        context.close()


def run_mobile_layout(pw, chromium_browser):
    # 1) Chromium Mobile Viewport (verpflichtend)
    context = chromium_browser.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True, device_scale_factor=2, locale="de-DE")
    context.route("**/*", combined_router)
    page = context.new_page()
    errors = attach_error_collectors(page)
    try:
        page.goto(BASE_URL, wait_until="domcontentloaded")
        page.wait_for_selector("#auth-username")
        fs = page.evaluate("parseFloat(getComputedStyle(document.querySelector('#auth-username')).fontSize)")
        assert fs >= 16, f"Mobiles Input-Font-Size zu klein ({fs}px -> iOS Auto-Zoom)"
        page.locator("#auth-local").click()
        page.locator('[data-start-system="eu"]').click()
        page.wait_for_function("window.worldeco.started === true", timeout=8000)
        page.wait_for_timeout(500)
        sw = page.evaluate("document.documentElement.scrollWidth")
        assert sw <= 391, f"Horizontales Overflow auf 390px: scrollWidth={sw}"
        page.evaluate("window.worldeco.setMobileSheet(true)")
        page.wait_for_timeout(250)
        page.screenshot(path="/tmp/worldeco-screenshots/mobile-390-sheet.png")
        page.evaluate("window.worldeco.setMobileSheet(false)")
        page.wait_for_timeout(200)
        page.screenshot(path="/tmp/worldeco-screenshots/mobile-390-map-topbar.png")
        page.evaluate("window.worldeco.openLeaderboard({})")
        page.wait_for_selector(".leaderboard-modal")
        rect = page.evaluate("() => { const r = document.querySelector('.leaderboard-modal').getBoundingClientRect(); return { left: r.left, right: r.right, width: r.width }; }")
        assert rect["left"] >= -2 and rect["right"] <= 392, f"Bestenliste ragt aus 390px-Viewport heraus: {rect}"
        page.screenshot(path="/tmp/worldeco-screenshots/mobile-390-leaderboard.png")
        unexpected = [e for e in errors if "status of 401" not in e and "Unauthorized" not in e]
        assert not unexpected, f"Mobile Chromium Fehler: {unexpected}"
        print("[OK] Mobil Chromium 390x844: 16px-Inputs, kein Overflow, Bottom-Sheet, Bestenliste")
    finally:
        context.close()

    # 2) WebKit Mobile Layouttest (optional, sofern WebKit-Binary auf dem Rechner installiert ist)
    try:
        wk = pw.webkit.launch()
    except Exception as exc:
        print(f"[SKIP] Playwright WebKit nicht startbar ({str(exc)[:120]}) – Chromium Mobile lief erfolgreich.")
        return
    context = wk.new_context(viewport={"width": 390, "height": 844}, is_mobile=True, has_touch=True, device_scale_factor=2, locale="de-DE")
    context.route("**/*", combined_router)
    page = context.new_page()
    errors = attach_error_collectors(page)
    try:
        page.goto(BASE_URL, wait_until="domcontentloaded")
        page.wait_for_selector("#auth-local", timeout=15000)
        page.locator("#auth-local").click()
        page.wait_for_selector('[data-start-system="china"]', timeout=10000)
        fs = page.evaluate("parseFloat(getComputedStyle(document.querySelector('.terrain-select')).fontSize)")
        assert fs >= 16, f"WebKit: Terrain-Select unter 16px ({fs})"
        page.locator('[data-start-system="china"]').click()
        page.wait_for_function("window.worldeco.started === true", timeout=10000)
        page.wait_for_timeout(700)
        sw = page.evaluate("document.documentElement.scrollWidth")
        assert sw <= 391, f"WebKit: Horizontales Overflow auf 390px: {sw}"
        page.screenshot(path="/tmp/worldeco-screenshots/webkit-mobile-china-390.png")
        unexpected = [e for e in errors if "status of 401" not in e and "Unauthorized" not in e]
        assert not unexpected, f"WebKit Mobile Fehler: {unexpected}"
        print("[OK] Mobil WebKit 390x844: China-Start, kein Overflow, 16px-Select")
    finally:
        context.close()
        wk.close()


def _hit_tap_info(page, sel):
    return page.evaluate("""(sel) => {
      const el = document.querySelector(sel);
      if (!el) return { ok: false, reason: 'missing' };
      const r = el.getBoundingClientRect();
      if (r.width === 0 || r.height === 0) return { ok: false, reason: 'zero-size' };
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      const hit = document.elementFromPoint(cx, cy);
      return { ok: Boolean(hit && (hit === el || el.contains(hit))) && r.top >= 0 && r.bottom <= window.innerHeight, x: cx, y: cy };
    }""", sel)


def _pure_tap(page, sel):
    info = _hit_tap_info(page, sel)
    assert info['ok'], f"Pure touch tap not possible on {sel}: {info}"
    page.touchscreen.tap(info['x'], info['y'])


def _scroll_in_container(page, sel):
    page.evaluate("""(sel) => {
      const b = document.querySelector(sel);
      const c = b.closest('.intro-countries, .auth-body, .policy-scroll, .modal-body, .lb-body') || b.closest('.modal');
      if (!c) return;
      const cr = c.getBoundingClientRect(), r = b.getBoundingClientRect();
      c.scrollTop += (r.top - (cr.top + cr.height / 2));
    }""", sel)
    page.wait_for_timeout(180)


def run_mobile_touch_usability(pw, chromium_browser):
    webkit_browser = None
    try:
        webkit_browser = pw.webkit.launch()
    except Exception:
        webkit_browser = None

    engines = [("chromium-touch", chromium_browser)]
    if webkit_browser is not None:
        engines.append(("webkit-touch", webkit_browser))

    try:
        for name, browser in engines:
            for W, H, landscape in [(390, 844, False), (844, 390, True)]:
                ctx = browser.new_context(viewport={"width": W, "height": H}, is_mobile=True, has_touch=True, device_scale_factor=2, locale="de-DE")
                ctx.route("**/*", combined_router)
                page = ctx.new_page()
                errors = attach_error_collectors(page)
                try:
                    page.goto(BASE_URL, wait_until="domcontentloaded")
                    page.wait_for_selector("#auth-local")
                    page.wait_for_timeout(400)
                    _scroll_in_container(page, "#auth-local")
                    _pure_tap(page, "#auth-local")
                    page.wait_for_selector(".intro-modal", timeout=8000)
                    page.wait_for_timeout(400)
                    assert page.evaluate("getComputedStyle(document.querySelector('.intro-countries')).overflowY") == "auto"

                    if name == "chromium-touch" and not landscape:
                        cdp = ctx.new_cdp_session(page)
                        before = page.evaluate("document.querySelector('.intro-countries').scrollTop")
                        cdp.send("Input.dispatchTouchEvent", {"type": "touchStart", "touchPoints": [{"x": W/2, "y": 640}]})
                        for step in range(1, 9):
                            cdp.send("Input.dispatchTouchEvent", {"type": "touchMove", "touchPoints": [{"x": W/2, "y": 640 - step*28}]})
                            page.wait_for_timeout(18)
                        cdp.send("Input.dispatchTouchEvent", {"type": "touchEnd", "touchPoints": []})
                        page.wait_for_timeout(250)
                        after = page.evaluate("document.querySelector('.intro-countries').scrollTop")
                        assert after > before, f"Touch swipe did not scroll intro ({before} -> {after})"

                    # Start China via pure touch coordinates, then reopen model dialog and start EU
                    for target_sys in ("china", "eu"):
                        _scroll_in_container(page, f'[data-start-system="{target_sys}"]')
                        _pure_tap(page, f'[data-start-system="{target_sys}"]')
                        page.wait_for_function("window.worldeco.started === true", timeout=8000)
                        assert page.evaluate("window.worldeco.game.systemId") == target_sys
                        page.wait_for_timeout(700)
                        if target_sys == "china":
                            _pure_tap(page, "#open-countries-btn")
                            page.wait_for_selector(".intro-modal")
                            page.wait_for_timeout(300)

                    assert "mobile-sheet-closed" in page.evaluate("document.body.className")
                    if not landscape:
                        page.evaluate("window.worldeco.world.resetCamera(true)")
                        page.wait_for_timeout(150)
                        z = page.evaluate("window.worldeco.world.cam.zoom")
                        assert z >= 0.28, f"Mobile home zoom too small: {z}"
                    else:
                        tb = page.evaluate("() => { const r = document.querySelector('.map-toolbar').getBoundingClientRect(); return { b: r.bottom, t: r.top, h: innerHeight }; }")
                        assert tb["b"] <= H and tb["t"] >= 0, f"Landscape map toolbar out of viewport: {tb}"

                    _pure_tap(page, "#mobile-policy-peek")
                    page.wait_for_timeout(450)
                    assert not page.evaluate("document.body.classList.contains('mobile-sheet-closed')")
                    _pure_tap(page, "#simulate-btn")
                    if _hit_tap_info(page, "#skip-sim-btn")["ok"]:
                        page.evaluate("() => { const b = document.querySelector('#skip-sim-btn'); if (b && !b.disabled) b.click(); }")
                    page.wait_for_function("window.worldeco.game.completedRounds >= 1", timeout=15000)
                    page.wait_for_timeout(700)
                    if page.locator("#continue-round-btn").count():
                        _scroll_in_container(page, "#continue-round-btn")
                        _pure_tap(page, "#continue-round-btn")
                        page.wait_for_timeout(300)
                    if page.locator(".event-modal").count():
                        idx = page.evaluate("() => [...document.querySelectorAll('[data-event-choice]')].findIndex(x => !x.disabled)")
                        assert idx >= 0
                        _scroll_in_container(page, f'[data-event-choice="{idx}"]')
                        _pure_tap(page, f'[data-event-choice="{idx}"]')
                        page.wait_for_timeout(350)
                    assert page.evaluate("window.worldeco.game.completedRounds") == 1
                    assert page.evaluate("document.body.classList.contains('mobile-sheet-closed')"), "Sheet not closed after round/event flow"

                    _pure_tap(page, "#leaderboard-btn")
                    page.wait_for_selector(".leaderboard-modal")
                    page.wait_for_timeout(600)
                    fb = page.evaluate("() => { const r = document.querySelector('#lb-refresh').getBoundingClientRect(); return r.bottom; }")
                    vh = page.evaluate("() => window.visualViewport ? window.visualViewport.height : window.innerHeight")
                    assert fb <= vh, f"Leaderboard footer below visible viewport: {fb} > {vh}"
                    close_info = page.evaluate("() => { const r = document.querySelector('.lb-close-dark').getBoundingClientRect(); return { x: r.left+r.width/2, y: r.top+r.height/2 }; }")
                    page.touchscreen.tap(close_info["x"], close_info["y"])
                    page.wait_for_timeout(250)
                    assert page.locator(".leaderboard-modal").count() == 0

                    # Simulated iOS keyboard height constraint
                    page.evaluate("window.worldeco.openAuthGate({ proceed: false })")
                    page.wait_for_selector(".auth-gate-modal")
                    page.evaluate("document.documentElement.style.setProperty('--vvh', '430px')")
                    page.wait_for_timeout(150)
                    _scroll_in_container(page, "#auth-local")
                    bottom = page.evaluate("() => document.querySelector('#auth-local').getBoundingClientRect().bottom")
                    assert bottom <= 432, f"#auth-local unreachable with simulated keyboard: {bottom}"

                    unexpected = [e for e in errors if "status of 401" not in e and "Unauthorized" not in e]
                    assert not unexpected, f"{name} {W}x{H} errors: {unexpected}"
                    print(f"[OK] Pure-Touch-Test {name} {W}x{H}: Intro-Scroll, China/EU-Start, Sheet, 1 Runde+Event, Sheet-zu, Bestenliste, Tastatur-Layout")
                finally:
                    ctx.close()
    finally:
        if webkit_browser is not None:
            try:
                webkit_browser.close()
            except Exception:
                pass


def run_favorites_flow(browser):
    context = browser.new_context(viewport={"width": 1440, "height": 900}, locale="de-DE", permissions=["clipboard-read", "clipboard-write"])
    context.route("**/*", combined_router)
    page = context.new_page()
    errors = attach_error_collectors(page)
    out_dir = "/tmp/worldeco-screenshots"
    try:
        page.goto(BASE_URL, wait_until="domcontentloaded")
        page.wait_for_selector("#auth-local", timeout=10000)
        page.locator("#auth-local").click()
        page.wait_for_selector(".daily-box [data-daily-system='china']", timeout=8000)
        assert page.locator("#start-own-duel-btn").count() == 1

        # Daily Challenge China start
        page.locator("[data-daily-system='china']").click()
        page.wait_for_function("window.worldeco.started === true && window.worldeco.game.challenge?.mode === 'daily'")
        ch = page.evaluate("window.worldeco.game.challenge")
        assert isinstance(ch.get("seed"), int) and len(ch.get("key", "")) == 10
        assert page.evaluate("window.worldeco.game.options.dynamicEvents") is True

        # Factions card + promise accept + sound toggle
        page.locator("#factions-card").click()
        page.wait_for_selector(".faction-detail-card")
        assert page.locator(".faction-detail-card").count() == 5
        page.screenshot(path=f"{out_dir}/feature-factions-modal-1440.png")
        assert page.locator("[data-accept-promise]").count() > 0
        page.locator("[data-accept-promise]").first.click()
        page.wait_for_timeout(200)
        assert page.evaluate("window.worldeco.game.promises.length") == 1
        page.keyboard.press("Escape")
        page.wait_for_timeout(150)
        page.locator("#sound-btn").click()
        page.locator("#sound-btn").click()

        # Election year campaign action on year 6 (reveal via draft step render)
        page.evaluate("""() => {
          const g = window.worldeco.game;
          g.round = 6; g.completedRounds = 5; g.ap = 14;
          g.allocations = { 0: 0, 1: 0, 3: 0, 4: 0 };
          g.values = [18, 13, 8, 18, 18, 13, 21, 12];
        }""")
        page.evaluate("window.worldeco.openFactionsModal(); window.worldeco.openFactionsModal")
        # Force renderDynamic via keyboard 'h' help modal open/close or simulate call via API advisor? Use public method on button after closing modal
        page.keyboard.press("Escape")
        page.wait_for_timeout(150)
        # Open countries intro triggers renderAll? No; use window.worldeco.simulate? Simulate would advance round. Trigger range input event on Sanierung:
        page.evaluate("""() => {
          const r = document.querySelector('[data-lever-range="0"]');
          r.value = '2'; r.dispatchEvent(new Event('input', { bubbles: true }));
          r.value = '0'; r.dispatchEvent(new Event('input', { bubbles: true }));
        }""")
        page.wait_for_selector("#election-box:not([hidden]) .election-live-card")
        assert page.locator("#election-box [data-campaign]").count() == 3
        page.screenshot(path=f"{out_dir}/feature-election-box-1440.png")
        page.locator("#election-box [data-campaign]:not([disabled])").first.click()
        page.wait_for_timeout(200)
        assert page.evaluate("window.worldeco.game.lastCampaignRound") == 6
        assert page.evaluate("window.worldeco.game.electionBonus") > 0

        # Own duel run finishing round 12 -> certificate contains invite link; friend opens URL and starts duel
        page.evaluate("window.worldeco.startDuelRun()")
        page.wait_for_timeout(200)
        assert page.evaluate("window.worldeco.game.challenge?.mode") == "duel"
        page.evaluate("""() => {
          const g = window.worldeco.game;
          g.completedRounds = 11; g.round = 12;
          g.values = [20, 13, 12, 18, 19, 13, 21, 18];
          g.pendingEvent = null; g.options.elections = false;
          const r = document.querySelector('[data-lever-range="0"]');
          r.value = '0'; r.dispatchEvent(new Event('input', { bubbles: true }));
        }""")
        page.locator("#simulate-btn").click()
        page.evaluate("() => { const b = document.querySelector('#skip-sim-btn'); if (b && !b.disabled) b.click(); }")
        page.wait_for_function("window.worldeco.game.completedRounds === 12", timeout=20000)
        page.wait_for_selector(".duel-result-panel .duel-link-row input", timeout=10000)
        link = page.locator(".duel-result-panel .duel-link-row input").input_value()
        assert "?duell=" in link
        page.screenshot(path=f"{out_dir}/feature-duel-invite-1440.png")
        # Click copy button (must not throw)
        page.locator("[data-copy-duel-link]").click()
        page.wait_for_timeout(150)

        # Friend opens the duel link and starts via intro banner
        page.goto(link, wait_until="domcontentloaded")
        page.wait_for_selector(".intro-modal, #auth-local", timeout=10000)
        if page.locator("#auth-local").count() and page.locator("#auth-local").is_visible():
            page.locator("#auth-local").click()
        page.wait_for_selector("#start-duel-from-link-btn", timeout=8000)
        page.screenshot(path=f"{out_dir}/feature-duel-invite-intro-1440.png")
        page.locator("#start-duel-from-link-btn").click()
        page.wait_for_function("window.worldeco.game.challenge?.mode === 'duel' && !!window.worldeco.game.challenge?.opponent", timeout=8000)
        assert page.evaluate("window.worldeco.game.challenge.seed") == page.evaluate("window.worldeco.game.challenge.opponent.s")

        unexpected = [e for e in errors if "status of 401" not in e and "Unauthorized" not in e]
        assert not unexpected, f"Favorites flow browser errors: {unexpected}"
        print("[OK] Favoriten-Flow: Daily-Challenge, Fraktionen & Versprechen, Wahlbanner & Wahlkampf, Duell-Link-Roundtrip & Sound ohne Fehler")
    finally:
        context.close()


def wait_for_server(proc, timeout_s=30):
    deadline = time.time() + timeout_s
    while time.time() < deadline:
        if proc.poll() is not None:
            raise RuntimeError(f"Vite preview beendet sich vorzeitig (Exit {proc.returncode})")
        try:
            with urllib.request.urlopen(BASE_URL + "/", timeout=2) as res:
                if res.status == 200:
                    return
        except Exception:
            time.sleep(0.3)
    raise RuntimeError("Vite preview wurde innerhalb von 30s nicht erreichbar")


def main():
    from playwright.sync_api import sync_playwright

    subprocess.run(["npm", "run", "build"], cwd=str(ROOT), check=True, stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
    preview = subprocess.Popen(
        ["npx", "vite", "preview", "--host", "127.0.0.1", "--port", str(PORT), "--strictPort"],
        cwd=str(ROOT),
        start_new_session=True,
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
    )
    try:
        wait_for_server(preview)
        Path("/tmp/worldeco-screenshots").mkdir(parents=True, exist_ok=True)
        with sync_playwright() as p:
            launch_kwargs = {"headless": True, "args": ["--no-sandbox"]}
            if os.path.exists(CHROME_FOR_TESTING):
                launch_kwargs["executable_path"] = CHROME_FOR_TESTING
            browser = p.chromium.launch(**launch_kwargs)
            try:
                for sid in ("usa", "china", "eu"):
                    run_desktop_system(browser, sid, save_screenshots=(sid == "usa"))
                run_login_and_reload(browser)
                run_mobile_layout(p, browser)
                run_mobile_touch_usability(p, browser)
                run_favorites_flow(browser)
            finally:
                browser.close()
        print("ALLE BROWSER-SMOKE-TESTS ERFOLGREICH.")
    finally:
        try:
            os.killpg(preview.pid, signal.SIGTERM)
            preview.wait(timeout=5)
        except Exception:
            try:
                os.killpg(preview.pid, signal.SIGKILL)
            except Exception:
                pass


if __name__ == "__main__":
    main()
