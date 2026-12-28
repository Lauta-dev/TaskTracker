#!/usr/bin/env python3
"""E2E del popup Preact/MV3 contra un mock local, con Firefox headless.

Instala el XPI real en Firefox y abre el bundle compilado exacto mediante un
harness HTTP: Firefox 162 bloquea la navegación de Marionette a moz-extension://.
El harness solo inyecta un shim de browser.storage/permissions, sin tocar los
assets compilados.
"""
import json
import os
import re
import sys
import threading
import time
import urllib.parse
import zipfile
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from selenium import webdriver
from selenium.webdriver.common.by import By
from selenium.webdriver.common.keys import Keys
from selenium.webdriver.firefox.options import Options
from selenium.webdriver.firefox.service import Service
from selenium.webdriver.support.ui import Select

ROOT = Path(__file__).resolve().parents[2]
BUILD = ROOT / 'dist/extension'
XPI = Path('/tmp/opencode/bitacora-preact.xpi')
GECKODRIVER = '/tmp/opencode/geckodriver'
FIREFOX = '/usr/bin/firefox'

PORT = 8799
KEY = 'mock-key-e2e-123'
BASE = f'http://127.0.0.1:{PORT}'

TODAY = time.strftime('%Y-%m-%d')
entries = [
    {'id': 101, 'date': '2026-12-02', 'type': 'Listening', 'source': 'Series',
     'content': 'The Office S01 E03', 'duration': '0:30:00', 'note': '', 'url': '', 'area': 'ingles'},
    {'id': 102, 'date': '2026-12-04', 'type': 'Reading', 'source': 'Movies',
     'content': 'Atomic Habits cap. 1', 'duration': '0:20:00', 'note': '', 'url': '', 'area': 'ingles'},
]
creates = []
keys_created = []


class Handler(BaseHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'

    def log_message(self, *args):
        pass

    def cors_headers(self):
        origin = self.headers.get('Origin') or '*'
        self.send_header('Access-Control-Allow-Origin', origin)
        self.send_header('Access-Control-Allow-Credentials', 'true')
        self.send_header('Access-Control-Allow-Headers', 'Authorization,Content-Type,Accept')
        self.send_header('Access-Control-Allow-Methods', 'GET,POST,PATCH,DELETE,OPTIONS')
        self.send_header('Vary', 'Origin')

    def send_json(self, status, data=None):
        body = json.dumps(data, ensure_ascii=False).encode('utf-8') if data is not None else b''
        self.send_response(status)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', str(len(body)))
        self.cors_headers()
        self.end_headers()
        self.wfile.write(body)

    def body(self):
        n = int(self.headers.get('Content-Length') or 0)
        return json.loads(self.rfile.read(n).decode('utf-8')) if n else {}

    def auth(self):
        return self.headers.get('Authorization') == f'Bearer {KEY}'

    def do_OPTIONS(self):
        self.send_response(204)
        self.cors_headers()
        self.end_headers()

    def do_GET(self):
        path = urllib.parse.urlparse(self.path).path
        if path == '/entries':
            return self.send_json(200 if self.auth() else 401,
                                  entries if self.auth() else {'error': 'Unauthorized'})
        if path == '/popup.html':
            shim = """<script>
              window.browser = {
                storage: {
                  local: (() => { const d = {}; return {
                    get: async (k) => { const out = {}; for (const key of (Array.isArray(k) ? k : [k])) if (key in d) out[key] = d[key]; return out; },
                    set: async (o) => { Object.assign(d, o); },
                    remove: async (k) => { delete d[k]; },
                  }; })(),
                  onChanged: { addListener() {}, removeListener() {} },
                },
                permissions: {
                  contains: async ({ origins }) => origins.every((o) => o.includes('127.0.0.1') || o.includes('localhost') || o.includes('youtube.com')),
                  request: async () => true,
                  remove: async () => true,
                },
              };
            </script>"""
            html = (BUILD / 'popup.html').read_text(encoding='utf-8').replace('<head>', '<head>' + shim, 1)
            raw = html.encode('utf-8')
            self.send_response(200)
            self.send_header('Content-Type', 'text/html; charset=utf-8')
            self.send_header('Content-Length', str(len(raw)))
            self.end_headers()
            self.wfile.write(raw)
            return
        if path.startswith('/assets/'):
            file = BUILD / path.lstrip('/')
            if file.is_file():
                raw = file.read_bytes()
                ctype = 'text/javascript' if file.suffix == '.js' else 'text/css' if file.suffix == '.css' else 'font/woff2'
                self.send_response(200)
                self.send_header('Content-Type', ctype)
                self.send_header('Content-Length', str(len(raw)))
                self.end_headers()
                self.wfile.write(raw)
                return
        if path == '/article':
            html = (b'<!doctype html><html><head><meta property="og:title" content="Mock Article">'
                    b'<meta property="og:video:duration" content="PT15M30S"></head></html>')
            self.send_response(200)
            self.send_header('Content-Type', 'text/html; charset=utf-8')
            self.send_header('Content-Length', str(len(html)))
            self.send_header('Access-Control-Allow-Origin', '*')
            self.end_headers()
            self.wfile.write(html)
            return
        self.send_json(404, {'error': 'Not found'})

    def do_POST(self):
        path = urllib.parse.urlparse(self.path).path
        body = self.body()
        if path == '/auth/login':
            username = str(body.get('username') or '').strip()
            password = str(body.get('password') or '')
            if not username or not password:
                return self.send_json(401, {'error': 'Usuario o contraseña incorrectos'})
            self.send_response(200)
            self.send_header('Content-Type', 'application/json')
            body_bytes = json.dumps({'username': username}).encode('utf-8')
            self.send_header('Content-Length', str(len(body_bytes)))
            self.send_header('Set-Cookie', 'bitacora_session=mock; Path=/')
            self.cors_headers()
            self.end_headers()
            self.wfile.write(body_bytes)
            return
        if path == '/auth/keys':
            if 'bitacora_session=mock' not in (self.headers.get('Cookie') or ''):
                return self.send_json(401, {'error': 'Inicia sesión primero'})
            key = {'id': 1 + len(keys_created), 'name': body.get('name') or '', 'key': KEY}
            keys_created.append(key)
            return self.send_json(201, key)
        if not self.auth():
            return self.send_json(401, {'error': 'Unauthorized'})
        rec = {'id': 1101 + len(creates),
               **{k: body.get(k, '') for k in ('date', 'type', 'source', 'content', 'duration', 'note', 'url', 'area')}}
        creates.append(dict(body))
        entries.append(rec)
        self.send_json(201, rec)


def package():
    with zipfile.ZipFile(XPI, 'w', zipfile.ZIP_DEFLATED) as z:
        for file in sorted(BUILD.rglob('*')):
            if file.is_file():
                z.write(file, file.relative_to(BUILD).as_posix())


def make_driver():
    opts = Options()
    opts.binary_location = FIREFOX
    opts.add_argument('-headless')
    proxy = os.environ.get('HTTPS_PROXY') or os.environ.get('HTTP_PROXY')
    if proxy:
        p = urllib.parse.urlparse(proxy)
        if p.hostname and p.port:
            opts.set_preference('network.proxy.type', 1)
            opts.set_preference('network.proxy.http', p.hostname)
            opts.set_preference('network.proxy.http_port', p.port)
            opts.set_preference('network.proxy.ssl', p.hostname)
            opts.set_preference('network.proxy.ssl_port', p.port)
            opts.set_preference('network.proxy.no_proxies_on', 'localhost, 127.0.0.1, 127.0.0.2')
    return webdriver.Firefox(options=opts, service=Service(executable_path=GECKODRIVER))


def wait(fn, desc, timeout=15):
    end = time.time() + timeout
    while time.time() < end:
        try:
            if fn():
                return
        except Exception:
            pass
        time.sleep(0.08)
    raise AssertionError('TIMEOUT: ' + desc)


def js(d, script, *args):
    return d.execute_script(script, *args)


def fill(d, sel, text):
    el = d.find_element(By.CSS_SELECTOR, sel)
    el.click()
    el.send_keys(Keys.CONTROL, 'a')
    el.send_keys(Keys.BACK_SPACE)
    if text:
        el.send_keys(text)


def main():
    package()
    with zipfile.ZipFile(XPI) as z:
        names = set(z.namelist())
        manifest = json.loads(z.read('manifest.json'))
        html = z.read('popup.html').decode('utf-8')
    assert 'manifest.json' in names and 'popup.html' in names
    assert not any('options.html' in n or n.endswith('sw.js') or 'manifest.webmanifest' in n for n in names)
    assert 'options_ui' not in manifest
    assert manifest['content_security_policy']['extension_pages'] == "script-src 'self'; object-src 'self'"
    assert not re.search(r'<script[^>]*>\s*\S[^<]*</script>|<style|<[^>]*\son[a-z]+\s*=|javascript:', html, re.I)

    server = ThreadingHTTPServer(('127.0.0.1', PORT), Handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    d = make_driver()
    checks = 0

    def check(cond, label):
        nonlocal checks
        checks += 1
        if not cond:
            raise AssertionError('FALLO: ' + label)

    try:
        addon_id = d.install_addon(str(XPI), temporary=True)
        assert addon_id == 'bitacora-estudio@lautaro.local', f'addon no cargado: {addon_id}'
        d.set_window_size(500, 1000)
        d.get(f'{BASE}/popup.html')
        wait(lambda: js(d, "return !!document.querySelector('#popup-conn-base')"), 'conexión inicial')
        d.save_screenshot('/tmp/opencode/preact-01-connection.png')

        print('=== CONEXIÓN INTEGRADA ===')
        check(js(d, "return !!document.querySelector('.ext-conn')"), 'vista conexión al inicio')
        check(js(d, "return !document.querySelector('.ext-conn-head button')"), 'sin botón volver antes de conectar')
        check(js(d, "return document.querySelector('#popup-conn-base').value") == 'http://localhost:8787', 'URL por defecto')
        fill(d, '#popup-conn-base', BASE)
        fill(d, '#popup-conn-key', KEY)
        d.find_element(By.CSS_SELECTOR, '[data-connect]').click()
        wait(lambda: js(d, "return !!document.querySelector('.ext-form')"), 'formulario principal')
        print('  conexión OK')

        print('=== LAYOUT DEL POPUP ===')
        check(js(d, "return getComputedStyle(document.body).backgroundColor") == 'rgb(15, 14, 19)', 'fondo #0f0e13')
        check(js(d, "return !document.querySelector('label[for=\"popup-entry-date\"]')"), 'fecha sin label')
        check(js(d, "return document.querySelector('#popup-entry-date').parentElement === document.querySelector('.ext-form-head button').parentElement"), 'ajustes junto a date')
        check(js(d, "return !!document.querySelector('.ext-form-head button svg')"), 'icono sliders')
        types = js(d, "return [...document.querySelectorAll('#f-hab option')].map(o=>o.value)").__str__()
        check(all(t in types for t in ['Listening', 'Reading', 'Speaking', 'Writing', 'Grammar', 'Vocabulary', 'Pronunciation', 'Use of English']), '8 tipos')
        sources = js(d, "return [...document.querySelectorAll('#f-rec option')].map(o=>o.value)")
        check(sources == ['', 'YT', 'Series', 'Movies'], f'fuentes: {sources}')
        t_top = js(d, "return document.querySelector('#f-hab').getBoundingClientRect().top")
        s_top = js(d, "return document.querySelector('#f-rec').getBoundingClientRect().top")
        check(abs(t_top - s_top) < 2, 'Tipo y Fuente alineados')
        t_left = js(d, "return document.querySelector('#f-hab').getBoundingClientRect().left")
        s_left = js(d, "return document.querySelector('#f-rec').getBoundingClientRect().left")
        check(t_left < s_left, 'Tipo antes que Fuente')
        # Recurso unificado: input + botón de solo icono justo al lado
        toggle = d.find_element(By.CSS_SELECTOR, '#f-cont + button')
        check(js(d, "return document.querySelector('#f-cont').getBoundingClientRect().right <= document.querySelector('#f-cont + button').getBoundingClientRect().left + 1"), 'botón junto al input')
        check(js(d, "return document.querySelector('#f-cont + button').querySelectorAll('svg').length") == 1, 'toggle solo icono')
        check(js(d, "return document.querySelector('#f-cont + button').textContent.trim()") == '', 'toggle sin texto')
        # Borde único incluso con foco
        check(js(d, "return getComputedStyle(document.querySelector('#f-cont')).boxShadow") == 'none', 'sin box-shadow')
        d.find_element(By.CSS_SELECTOR, '#f-cont').click()
        check(js(d, "return getComputedStyle(document.querySelector('#f-cont')).boxShadow") == 'none', 'sin box-shadow al enfocar')
        check(js(d, "return getComputedStyle(document.querySelector('#f-cont')).borderTopWidth") == '1px', 'borde 1px')
        # Calendario y pie
        check(js(d, "return [...document.querySelectorAll('.ext-graph .grid-cols-7')].length") >= 1, 'calendario mensual')
        check(js(d, "return [...document.querySelectorAll('.ext-graph *')].some(e=>e.textContent.trim()==='L' && e.children.length===0)"), 'encabezado L M X J V S D')
        footer = js(d, "return document.querySelector('.ext-footer').textContent")
        check('Listening 50%' in footer and 'Reading 50%' in footer, f'footer: {footer}')
        d.save_screenshot('/tmp/opencode/preact-02-popup.png')
        print('  layout OK')

        print('=== FORMULARIO, DURACIÓN, AUTOFILL Y GUARDADO ===')
        d.find_element(By.CSS_SELECTOR, '#f-cont + button').click()
        fill(d, '#f-cont', BASE + '/article')
        time.sleep(2.0)
        name_hint = js(d, "return [...document.querySelectorAll('.ext-form p')].map(p=>p.textContent).join(' | ')")
        check('Mock Article' in name_hint, f'autocompletado nombre: {name_hint}')
        check(js(d, "return document.querySelector('#f-hab').value") == '', 'autofill no toca Tipo')
        src_opts = js(d, "return [...document.querySelectorAll('#f-rec option')].map(o=>o.value)")
        check('Artículo' in src_opts, f'fuente dinámica: {src_opts}')
        val = js(d, "return document.querySelector('#f-dur').value")
        check('15:30' in val, f'autocompletado duración: {val}')
        d.save_screenshot('/tmp/opencode/preact-03-autofill.png')
        # Conservar valores al alternar Nombre ↔ Enlace y no sobrescribir manual
        d.find_element(By.CSS_SELECTOR, '#f-cont + button').click()
        check(js(d, "return document.querySelector('#f-cont').value") == 'Mock Article', 'nombre autocompletado')
        fill(d, '#f-cont', 'The Office')
        d.find_element(By.CSS_SELECTOR, '#f-cont + button').click()
        check(js(d, "return document.querySelector('#f-cont').value") == BASE + '/article', 'enlace conservado')
        # Duración con fórmula y alta
        fill(d, '#f-dur', '=24x5')
        preview = js(d, "return [...document.querySelectorAll('.ext-form p')].map(p=>p.textContent).join(' | ')")
        check('2 h' in preview, f'vista previa fórmula: {preview}')
        d.find_element(By.CSS_SELECTOR, '#f-cont + button').click()
        check(js(d, "return document.querySelector('#f-cont').value") == 'The Office', 'nombre escrito no sobrescrito')
        fill(d, '#f-cont', 'Nueva sesión')
        Select(d.find_element(By.CSS_SELECTOR, '#f-hab')).select_by_value('Listening')
        Select(d.find_element(By.CSS_SELECTOR, '#f-rec')).select_by_value('YT')
        d.find_element(By.CSS_SELECTOR, '.ext-submit').click()
        wait(lambda: len(creates) >= 1, 'creación')
        check(creates[-1]['duration'] == '2:00:00' and creates[-1]['area'] == 'ingles', f'payload: {creates[-1]}')
        footer = js(d, "return document.querySelector('.ext-footer').textContent")
        check('Listening 67%' in footer and 'Reading 33%' in footer, f'footer tras crear: {footer}')
        # Vista de conexión desde ajustes y botón ×
        d.find_element(By.CSS_SELECTOR, '.ext-form-head button').click()
        wait(lambda: js(d, "return !!document.querySelector('.ext-conn-head button')"), 'ajustes')
        check(js(d, "return document.querySelector('#popup-conn-key').value") == KEY, 'key precargada')
        # Crear API key iniciando sesión contra el mock (/auth/login + /auth/keys)
        d.find_element(By.CSS_SELECTOR, '.conn-login summary').click()
        fill(d, '#popup-conn-username', 'estudiante')
        fill(d, '#popup-conn-password', 'secreto')
        d.save_screenshot('/tmp/opencode/preact-04-settings.png')
        d.find_element(By.CSS_SELECTOR, '[data-login]').click()
        wait(lambda: len(keys_created) >= 1 and js(d, "return !!document.querySelector('.ext-form')"), 'login y creación de API key')
        check(keys_created[-1]['name'] == 'Extensión Firefox · Bitácora', 'nombre de la key creada')
        # La key creada queda guardada en storage y se recarga al volver a ajustes
        d.find_element(By.CSS_SELECTOR, '.ext-form-head button').click()
        wait(lambda: js(d, "return !!document.querySelector('.ext-conn-head button')"), 'reabrir ajustes')
        check(js(d, "return document.querySelector('#popup-conn-key').value") == KEY, 'key creada guardada')
        check(js(d, "return document.querySelector('#popup-conn-username').value") == 'estudiante', 'usuario guardado')
        d.find_element(By.CSS_SELECTOR, '.ext-conn-head button').click()
        wait(lambda: js(d, "return !!document.querySelector('.ext-form')"), 'volver al formulario')
        print('  interacción OK')
        print(f'\nTODAS LAS COMPROBACIONES PASARON ({checks})')
        return 0
    except Exception as e:
        import traceback
        print('ERROR:', e)
        traceback.print_exc()
        return 1
    finally:
        d.quit()
        server.shutdown()


if __name__ == '__main__':
    sys.exit(main())
