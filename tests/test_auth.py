import re
import sys
import time
import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import app as server


class AuthenticationTests(unittest.TestCase):
    def setUp(self):
        server.app.config.update(TESTING=True)
        with server._auth_lock:
            server._sessions.clear()
            server._dashboard_grants.clear()
            server._socket_sessions.clear()
            server._held_socket_keys.clear()
            server._held_key_counts.clear()
            server._login_attempts.clear()
        self.client = server.app.test_client()

    def login(self):
        return self.client.post('/api/login', json={'pin': server.PIN})

    def open_dashboard(self):
        self.assertEqual(self.login().status_code, 200)
        response = self.client.get('/')
        self.assertEqual(response.status_code, 200)
        return response

    def test_unauthenticated_root_and_direct_navigation_require_login(self):
        response = self.client.get('/')
        self.assertEqual(response.status_code, 302)
        self.assertEqual(response.location, '/login')
        self.assertEqual(self.client.get('/login').status_code, 200)
        self.assertEqual(self.client.get('/').status_code, 302)

    def test_successful_login_sets_protected_cookies_and_opens_dashboard(self):
        response = self.login()
        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.get_json().get('success'))
        cookies = '\n'.join(response.headers.getlist('Set-Cookie'))
        self.assertTrue('dt_session=' in cookies and 'dt_dashboard_grant=' in cookies)
        self.assertTrue('HttpOnly' in cookies and 'SameSite=Strict' in cookies)
        self.assertTrue('Max-Age=28800' in cookies and 'Max-Age=60' in cookies)
        dashboard = self.client.get('/')
        self.assertEqual(dashboard.status_code, 200)
        self.assertIn('no-store', dashboard.headers.get('Cache-Control', ''))
        self.assertIsNone(self.client.get_cookie(server.DASHBOARD_GRANT_COOKIE_NAME))
        dashboard.close()

    def test_login_accepts_current_and_legacy_v1_request_fields(self):
        current_client = server.app.test_client()
        legacy_client = server.app.test_client()
        self.assertEqual(current_client.post('/api/login', json={'password': server.PIN}).status_code, 200)
        self.assertEqual(legacy_client.post('/api/login', json={'pin': server.PIN}).status_code, 200)
        source = (ROOT / 'static/js/login.js').read_text(encoding='utf-8')
        self.assertIn('JSON.stringify({ pin: pinInput.value })', source)

    def test_failed_login_never_grants_dashboard_or_session(self):
        response = self.client.post('/api/login', json={'pin': 'incorrect'})
        self.assertEqual(response.status_code, 401)
        self.assertEqual(response.get_json().get('error'), 'Unable to sign in.')
        self.assertIsNone(self.client.get_cookie(server.SESSION_COOKIE_NAME))
        self.assertEqual(self.client.get('/').status_code, 302)

    def test_reload_and_second_navigation_revoke_previous_session(self):
        self.open_dashboard().close()
        old_session = self.client.get_cookie(server.SESSION_COOKIE_NAME).value
        response = self.client.get('/')  # equivalent to a browser reload/direct dashboard request
        self.assertEqual(response.status_code, 302)
        self.assertEqual(response.location, '/login')
        self.client.set_cookie(server.SESSION_COOKIE_NAME, old_session)
        self.assertEqual(self.client.get('/api/status').status_code, 401)

    def test_multiple_tabs_share_session_and_second_dashboard_load_revokes_it(self):
        self.assertEqual(self.login().status_code, 200)
        second_tab = server.app.test_client()
        for cookie_name in (server.SESSION_COOKIE_NAME, server.DASHBOARD_GRANT_COOKIE_NAME):
            cookie = self.client.get_cookie(cookie_name)
            second_tab.set_cookie(cookie_name, cookie.value)

        self.assertEqual(self.client.get('/').status_code, 200)
        self.assertEqual(second_tab.get('/').status_code, 302)
        self.assertEqual(self.client.get('/api/status').status_code, 401)

    def test_unauthenticated_api_routes_are_rejected(self):
        self.assertEqual(self.client.get('/api/status').status_code, 401)
        self.assertEqual(self.client.get('/api/session').status_code, 401)
        for path in ['/api/volume', '/api/media', '/api/browser', '/api/logout']:
            response = self.client.post(path, json={})
            self.assertEqual(response.status_code, 401, path)

    def test_screen_stream_requires_cookie_not_query_parameter(self):
        self.assertEqual(self.client.get('/api/screen_stream').status_code, 401)
        self.assertEqual(self.client.get('/api/screen_stream?pin=not-a-credential').status_code, 401)
        self.open_dashboard().close()
        with patch.object(server, 'gen_frames', return_value=iter(())):
            response = self.client.get('/api/screen_stream')
            self.assertEqual(response.status_code, 200)
            response.close()

    def test_authenticated_api_controls_remain_operational(self):
        self.open_dashboard().close()
        with patch.object(server, 'get_local_ip', return_value='127.0.0.1'), \
             patch.object(server, 'get_volume_interface', return_value=None), \
             patch.object(server.pyautogui, 'press') as press, \
             patch.object(server.webbrowser, 'open') as open_browser:
            self.assertEqual(self.client.get('/api/status').status_code, 200)
            self.assertEqual(self.client.post('/api/volume', json={'action': 'mute'}).status_code, 200)
            self.assertEqual(self.client.post('/api/media', json={'action': 'play_pause'}).status_code, 200)
            self.assertEqual(self.client.post('/api/browser', json={'action': 'open', 'url': 'https://example.com'}).status_code, 200)
            self.assertGreaterEqual(press.call_count, 2)
            open_browser.assert_called_once()

    def test_media_previous_and_next_dispatch_independently(self):
        html = (ROOT / 'templates/index.html').read_text(encoding='utf-8')
        source = (ROOT / 'static/js/main.js').read_text(encoding='utf-8')
        for element_id in ('btn-media-prev', 'btn-media-next'):
            self.assertEqual(html.count(f'id="{element_id}"'), 1)
            self.assertIn(f"getElementById('{element_id}')", source)
        self.assertIn("btnMediaPrev.addEventListener('click', () => apiRequest('/api/media', { action: 'prev' }))", source)
        self.assertIn("btnMediaNext.addEventListener('click', () => apiRequest('/api/media', { action: 'next' }))", source)
        self.open_dashboard().close()
        with patch.object(server.pyautogui, 'press') as press:
            for action, expected_key in (('prev', 'prevtrack'), ('next', 'nexttrack')):
                self.assertIn(expected_key, server.pyautogui.KEYBOARD_KEYS)
                response = self.client.post('/api/media', json={'action': action})
                self.assertEqual(response.status_code, 200)
                self.assertTrue(response.get_json()['success'])
                press.assert_called_once_with(expected_key)
                press.reset_mock()

    def test_stream_cursor_overlay_uses_monitor_coordinates_and_frame_scale(self):
        image = server.Image.new('RGB', (160, 90), '#000000')
        monitor = {'left': -100, 'top': 30, 'width': 320, 'height': 180}
        server._draw_stream_cursor(image, monitor, (60, 120))
        # Desktop (60,120) is local monitor (160,90), then scaled to (80,45).
        self.assertEqual(image.getpixel((83, 51)), (255, 255, 255))

        untouched = server.Image.new('RGB', (160, 90), '#000000')
        server._draw_stream_cursor(untouched, monitor, (-101, 29))
        blank = server.Image.new('RGB', (160, 90), '#000000')
        self.assertEqual(untouched.tobytes(), blank.tobytes())

    def test_socket_rejects_unauthenticated_connection_and_control(self):
        with patch.object(server.pyautogui, 'press') as press:
            client = server.socketio.test_client(server.app)
            self.assertFalse(client.is_connected())
            with self.assertRaises(RuntimeError):
                client.emit('key_press', {'key': 'x'})
            with self.assertRaises(RuntimeError):
                client.emit('key_down', {'key': 'x'})
            with self.assertRaises(RuntimeError):
                client.emit('key_repeat', {'key': 'backspace'})
            press.assert_not_called()

    def test_key_hold_payload_rejects_unknown_keys_and_modifiers(self):
        self.assertIsNone(server._parse_key_hold({'key': 'not-a-key'}))
        self.assertIsNone(server._parse_key_hold({'key': 'a', 'modifiers': ['unknown']}))
        self.assertEqual(server._parse_key_hold({'key': 'right', 'modifiers': []}),
                         (('right', ()), ('right',)))

    def test_frontend_controlled_repeat_matches_server_keys_and_cleans_up(self):
        source = (ROOT / 'static/js/main.js').read_text(encoding='utf-8')
        match = re.search(r"const controlledRepeatKeys = new Set\(\[(.*?)\]\);", source, re.S)
        self.assertIsNotNone(match)
        frontend_keys = set(re.findall(r"'([^']+)'", match.group(1)))
        self.assertEqual(frontend_keys, server.CONTROLLED_REPEAT_KEYS)
        self.assertIn("socket.emit('key_repeat', held.payload)", source)
        release = source.split('function releaseHeldKeyboardKey', 1)[1].split('function startHeldKeyboardKey', 1)[0]
        self.assertIn('stopKeyboardRepeat(held)', release)
        self.assertIn("socket.emit('key_up', held.payload)", release)
        self.assertIn("window.addEventListener('blur'", source)
        self.assertIn("document.addEventListener('visibilitychange'", source)

    def test_socket_authenticates_cookie_and_reload_revokes_control(self):
        self.open_dashboard().close()
        old_session = self.client.get_cookie(server.SESSION_COOKIE_NAME).value
        with patch.object(server.pyautogui, 'press') as press:
            socket_client = server.socketio.test_client(server.app, flask_test_client=self.client)
            self.assertTrue(socket_client.is_connected())
            socket_client.emit('key_press', {'key': 'a'})
            press.assert_called_once_with('a')
            self.assertEqual(self.client.get('/').status_code, 302)
            self.assertFalse(socket_client.is_connected())
            press.reset_mock()
            self.client.set_cookie(server.SESSION_COOKIE_NAME, old_session)
            self.assertEqual(self.client.get('/api/status').status_code, 401)
            press.assert_not_called()

    def test_authenticated_socket_supports_middle_click(self):
        self.open_dashboard().close()
        socket_client = server.socketio.test_client(server.app, flask_test_client=self.client)
        with patch.object(server.pyautogui, 'middleClick') as middle_click, \
             patch.object(server.pyautogui, 'moveRel') as move_rel:
            socket_client.emit('mouse_click', {'button': 'middle'})
            socket_client.emit('mouse_move', {'dx': 2, 'dy': -1, 'sensitivity': 1.5})
            middle_click.assert_called_once()
            move_rel.assert_called_once_with(3.0, -1.5)
        socket_client.disconnect()

    def test_authenticated_socket_scroll_event_remains_protected_and_usable(self):
        self.open_dashboard().close()
        socket_client = server.socketio.test_client(server.app, flask_test_client=self.client)
        with patch.object(server.pyautogui, 'scroll') as scroll:
            socket_client.emit('mouse_scroll', {'dy': 24})
            scroll.assert_called_once_with(24)
        socket_client.disconnect()

    def test_authenticated_backspace_repeat_is_scoped_to_active_hold(self):
        self.open_dashboard().close()
        socket_client = server.socketio.test_client(server.app, flask_test_client=self.client)
        with patch.object(server.pyautogui, 'press') as press, \
             patch.object(server.pyautogui, 'keyDown') as key_down, \
             patch.object(server.pyautogui, 'keyUp') as key_up:
            socket_client.emit('key_down', {'key': 'backspace'})
            socket_client.emit('key_down', {'key': 'backspace'})
            press.assert_called_once_with('backspace')
            key_down.assert_not_called()
            socket_client.emit('key_repeat', {'key': 'backspace'})
            socket_client.emit('key_repeat', {'key': 'backspace'})
            self.assertEqual(press.call_args_list, [
                unittest.mock.call('backspace'),
                unittest.mock.call('backspace'),
                unittest.mock.call('backspace'),
            ])
            socket_client.emit('key_up', {'key': 'backspace'})
            key_up.assert_not_called()
            socket_client.emit('key_repeat', {'key': 'backspace'})
            self.assertEqual(press.call_count, 3)
            socket_client.emit('key_up', {'key': 'backspace'})
            self.assertFalse(server._held_socket_keys)
            socket_client.emit('key_down', {'key': 'backspace'})
            socket_client.disconnect()
            self.assertFalse(server._held_socket_keys)
            key_down.assert_not_called()
            key_up.assert_not_called()

    def test_authenticated_socket_holds_all_keyboard_keys_and_modifier_chords(self):
        self.open_dashboard().close()
        socket_client = server.socketio.test_client(server.app, flask_test_client=self.client)
        with patch.object(server.pyautogui, 'press') as press, \
             patch.object(server.pyautogui, 'keyDown') as key_down, \
             patch.object(server.pyautogui, 'keyUp') as key_up:
            socket_client.emit('key_down', {'key': 'right', 'modifiers': []})
            socket_client.emit('key_down', {'key': 'right', 'modifiers': []})
            socket_client.emit('key_repeat', {'key': 'right', 'modifiers': []})
            self.assertEqual(press.call_args_list, [
                unittest.mock.call('right'), unittest.mock.call('right')
            ])
            socket_client.emit('key_up', {'key': 'right', 'modifiers': []})
            socket_client.emit('key_repeat', {'key': 'right', 'modifiers': []})
            socket_client.emit('key_up', {'key': 'right', 'modifiers': []})
            self.assertEqual(press.call_count, 2)

            socket_client.emit('key_down', {'key': 'shift', 'modifiers': []})
            key_down.assert_called_once_with('shift')
            socket_client.emit('key_up', {'key': 'shift', 'modifiers': []})
            key_up.assert_called_once_with('shift')

            socket_client.emit('key_down', {'key': 'd', 'modifiers': ['win']})
            self.assertEqual(key_down.call_args_list[-2:], [
                unittest.mock.call('win'), unittest.mock.call('d')
            ])
            socket_client.emit('key_up', {'key': 'd', 'modifiers': ['win']})
            self.assertEqual(key_up.call_args_list[-2:], [
                unittest.mock.call('d'), unittest.mock.call('win')
            ])
            self.assertFalse(server._held_socket_keys)
            self.assertFalse(server._held_key_counts)
            socket_client.emit('key_down', {'key': 'num7', 'modifiers': []})
            socket_client.disconnect()
            self.assertFalse(server._held_socket_keys)
            self.assertFalse(server._held_key_counts)

    def test_password_change_hashes_credential_revokes_session_and_allows_new_login(self):
        previous = (server.AUTH_CONFIG_PATH, server.AUTH_CONFIG, server.PIN, server.PASSWORD_HASH)
        with tempfile.TemporaryDirectory() as directory:
            server.AUTH_CONFIG_PATH = str(Path(directory) / 'auth.json')
            server.AUTH_CONFIG = {'pin': '1234', 'secret_key': server.FLASK_SECRET_KEY}
            server.PIN = '1234'
            server.PASSWORD_HASH = None
            try:
                self.open_dashboard().close()
                origin = {'Origin': 'http://localhost'}
                bad_current = self.client.post('/api/change-password', json={
                    'current_password': 'wrong', 'new_password': 'A-secure-new-password',
                    'confirm_password': 'A-secure-new-password'
                }, headers=origin)
                self.assertEqual(bad_current.status_code, 401)
                mismatch = self.client.post('/api/change-password', json={
                    'current_password': '1234', 'new_password': 'A-secure-new-password',
                    'confirm_password': 'A-different-password'
                }, headers=origin)
                self.assertEqual(mismatch.status_code, 400)
                self.assertEqual(self.client.get('/api/session').status_code, 200)
                response = self.client.post('/api/change-password', json={
                    'current_password': '1234', 'new_password': 'A-secure-new-password',
                    'confirm_password': 'A-secure-new-password'
                }, headers=origin)
                self.assertEqual(response.status_code, 200)
                stored = Path(server.AUTH_CONFIG_PATH).read_text(encoding='utf-8')
                config = json.loads(stored)
                self.assertNotIn('pin', config)
                self.assertNotIn('A-secure-new-password', stored)
                self.assertTrue(server.check_password_hash(config['password_hash'], 'A-secure-new-password'))
                self.assertEqual(self.client.get('/api/session').status_code, 401)
                old_credential = server.app.test_client().post('/api/login', json={'pin': '1234'})
                self.assertEqual(old_credential.status_code, 401)
                self.assertEqual(self.client.post('/api/login', json={'password': 'A-secure-new-password'}).status_code, 200)
                self.assertEqual(self.client.get('/').status_code, 200)
            finally:
                server.AUTH_CONFIG_PATH, server.AUTH_CONFIG, server.PIN, server.PASSWORD_HASH = previous

    def test_password_change_requires_same_origin_and_password_minimum(self):
        previous = (server.AUTH_CONFIG_PATH, server.AUTH_CONFIG, server.PIN, server.PASSWORD_HASH)
        with tempfile.TemporaryDirectory() as directory:
            server.AUTH_CONFIG_PATH = str(Path(directory) / 'auth.json')
            server.AUTH_CONFIG = {'pin': '1234', 'secret_key': server.FLASK_SECRET_KEY}
            server.PIN = '1234'
            server.PASSWORD_HASH = None
            try:
                unauthenticated = self.client.post('/api/change-password', json={
                    'current_password': '1234', 'new_password': 'A-secure-new-password',
                    'confirm_password': 'A-secure-new-password'
                }, headers={'Origin': 'http://localhost'})
                self.assertEqual(unauthenticated.status_code, 401)
                self.open_dashboard().close()
                payload = {'current_password': '1234', 'new_password': 'short', 'confirm_password': 'short'}
                self.assertEqual(self.client.post('/api/change-password', json=payload).status_code, 403)
                response = self.client.post('/api/change-password', json=payload, headers={'Origin': 'http://localhost'})
                self.assertEqual(response.status_code, 400)
                self.assertEqual(server.PIN, '1234')
                self.assertEqual(self.client.get('/api/session').status_code, 200)
            finally:
                server.AUTH_CONFIG_PATH, server.AUTH_CONFIG, server.PIN, server.PASSWORD_HASH = previous

    def test_logout_revokes_session_and_clears_cookies(self):
        self.open_dashboard().close()
        response = self.client.post('/api/logout')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(self.client.get('/api/status').status_code, 401)
        self.assertTrue(any('Max-Age=0' in item for item in response.headers.getlist('Set-Cookie')))

    def test_dashboard_and_application_javascript_do_not_expose_or_store_pin(self):
        self.assertEqual(self.login().status_code, 200)
        dashboard = self.client.get('/')
        self.assertEqual(dashboard.status_code, 200)
        html = dashboard.get_data()
        dashboard.close()
        self.assertFalse(server.PIN.encode() in html, 'credential disclosure in dashboard')
        self.assertFalse(b'data-required-pin' in html or b'required_pin' in html, 'PIN template binding remains')
        storage_calls = re.findall(rb'localStorage\.(?:getItem|setItem)\(([^)]*)\)', html + (ROOT / 'static/js/main.js').read_bytes())
        self.assertTrue(storage_calls)
        self.assertTrue(all(b'themePreferenceKey' in call or b'digital-tie-theme' in call
                            or b'mouseSensitivityStorageKey' in call or b'digital-tie-mouse-sensitivity' in call
                            for call in storage_calls), 'only presentation preferences may use localStorage')
        self.assertNotRegex((ROOT / 'static/js/main.js').read_text(encoding='utf-8'), r'localStorage\.(?:getItem|setItem).*password')
        for rel in ['static/js/main.js', 'static/js/login.js']:
            source = (ROOT / rel).read_bytes()
            self.assertFalse(server.PIN.encode() in source, 'credential disclosure in frontend source')
            self.assertFalse(re.search(rb'\bsessionStorage\b', source), 'sessionStorage should not be used')
        self.assertNotIn('PIN = "', (ROOT / 'app.py').read_text(encoding='utf-8'))

    def test_service_worker_never_caches_or_falls_back_to_dashboard_html(self):
        source = (ROOT / 'sw.js').read_text(encoding='utf-8')
        assets = re.search(r'const ASSETS\s*=\s*\[(.*?)\];', source, re.S)
        self.assertIsNotNone(assets)
        self.assertNotRegex(assets.group(1), r"['\"]/(?:['\" ,])")
        self.assertIn("!requestUrl.pathname.startsWith('/static/')", source)
        self.assertNotIn("caches.match('/')", source)
        self.assertNotIn("request.mode === 'navigate'", source)
        self.assertIn('keys.filter(key => key !== CACHE_NAME)', source)
        self.assertIn('caches.delete(key)', source)
        clone_at = source.index('const responseForCache = response.clone()')
        open_at = source.index('caches.open(CACHE_NAME)', clone_at)
        self.assertLess(clone_at, open_at, 'clone the response before starting asynchronous cache work')
        self.assertIn('cache.put(request, responseForCache)', source)
        self.assertIn('digital-tie-static-v9', source)

    def test_control_sheet_backdrop_matches_javascript_and_precedes_sheets(self):
        html = (ROOT / 'templates/index.html').read_text(encoding='utf-8')
        source = (ROOT / 'static/js/main.js').read_text(encoding='utf-8')
        backdrop = html.index('id="sheet-backdrop"')
        first_sheet = html.index('class="control-sheet"')
        self.assertLess(backdrop, first_sheet)
        self.assertIn("getElementById('sheet-backdrop')", source)
        self.assertIn('if (!sheetBackdrop)', source)
        self.assertIn("sheetBackdrop.className = 'sheet-backdrop'", source)
        markup_ids = set(re.findall(r'\bid="([^"]+)"', html))
        script_ids = set(re.findall(r"getElementById\(['\"]([^'\"]+)", source))
        self.assertFalse(script_ids - markup_ids, f'missing dashboard DOM IDs: {sorted(script_ids - markup_ids)}')

    def test_screen_stage_is_persistent_and_control_navigation_has_no_screen_tab(self):
        html = (ROOT / 'templates/index.html').read_text(encoding='utf-8')
        source = (ROOT / 'static/js/main.js').read_text(encoding='utf-8')
        stage = html.index('id="screen-stage"')
        main_end = html.index('</main>', stage)
        stage_markup = html[stage:main_end]
        self.assertIn('id="screen-stream-img"', stage_markup)
        self.assertNotIn('data-tab="tab-screen"', html)
        self.assertNotIn('id="tab-screen"', html)
        self.assertIn('data-tab="tab-mouse"', html)
        self.assertIn('document.body.dataset.view = \'tab-mouse\'', source)
        view_switch = source[source.index('function setActiveView'):source.index('function openSheet')]
        self.assertNotIn('screenStage', view_switch)
        self.assertNotIn('updateScreenStream', view_switch)
        self.assertNotIn('is-mini', source)
        self.assertIn("connectSocket();\n    fetchStatus();\n    updateScreenStream();", source)

    def test_keyboard_hub_is_simplified_without_dropping_common_keys_or_numpad(self):
        html = (ROOT / 'templates/index.html').read_text(encoding='utf-8')
        self.assertNotIn('sheet-navigation', html)
        self.assertNotIn('sheet-functions', html)
        preserved_keys = ('shift', 'ctrl', 'alt', 'win', 'capslock', 'enter', 'space', 'backspace', 'tab', 'esc',
                          'numlock', 'divide', 'multiply', 'subtract', 'add', 'num0', 'num1', 'num2', 'num3',
                          'num4', 'num5', 'num6', 'num7', 'num8', 'num9', 'decimal')
        for key in preserved_keys:
            self.assertIn(f'data-key="{key}"', html)
            self.assertIn(key, server.pyautogui.KEYBOARD_KEYS)
        self.assertNotRegex(html, r'data-key="f(?:[1-9]|1[0-2])"')
        for key in ('up', 'down', 'left', 'right', 'pageup', 'pagedown', 'insert', 'delete'):
            self.assertNotIn(f'data-key="{key}"', html)
        self.assertIn('id="sheet-numpad"', html)

    def test_fullscreen_landscape_and_exit_are_graceful_and_stream_is_not_reinitialized(self):
        html = (ROOT / 'templates/index.html').read_text(encoding='utf-8')
        source = (ROOT / 'static/js/main.js').read_text(encoding='utf-8')
        css = (ROOT / 'static/css/style.css').read_text(encoding='utf-8')
        self.assertIn('id="btn-screen-exit-fullscreen"', html)
        self.assertIn('await screenStage.requestFullscreen()', source)
        self.assertIn("await orientation.lock('landscape')", source)
        self.assertLess(source.index('await screenStage.requestFullscreen()'), source.index("await orientation.lock('landscape')"))
        self.assertIn("document.addEventListener('fullscreenchange', syncScreenFullscreenState)", source)
        self.assertIn('orientation.unlock()', source)
        self.assertIn("event.key === 'Escape' && screenStage.classList.contains('screen-expanded')", source)
        self.assertIn('screen-floating', source)
        fullscreen_logic = source[source.index('async function enterScreenFullscreen'):source.index("btnScreenPopout.addEventListener")]
        self.assertNotIn('updateScreenStream()', fullscreen_logic)
        self.assertIn('object-fit: contain', css)

    def test_compact_header_keeps_logout_in_more_and_status_is_accessible(self):
        html = (ROOT / 'templates/index.html').read_text(encoding='utf-8')
        source = (ROOT / 'static/js/main.js').read_text(encoding='utf-8')
        css = (ROOT / 'static/css/style.css').read_text(encoding='utf-8')
        header = html[html.index('<header>'):html.index('</header>')]
        self.assertNotIn('btn-logout', header)
        self.assertIn('id="btn-more-logout"', html)
        self.assertIn('id="status-indicator" role="status" aria-live="polite"', header)
        self.assertNotIn('status-text', header)
        self.assertIn("socket.io.on('reconnect_attempt'", source)
        self.assertIn("socket.io.on('reconnect_failed'", source)
        self.assertIn("statusIndicator.setAttribute('aria-label'", source)
        self.assertIn('position: sticky;', css)

    def test_scroll_surface_uses_pointer_events_with_throttled_authenticated_event(self):
        html = (ROOT / 'templates/index.html').read_text(encoding='utf-8')
        source = (ROOT / 'static/js/main.js').read_text(encoding='utf-8')
        css = (ROOT / 'static/css/style.css').read_text(encoding='utf-8')
        self.assertIn('id="scroll-strip" aria-label=', html)
        self.assertIn('id="scroll-sensitivity" type="range"', html)
        self.assertIn('class="mouse-surface-layout"', html)
        scroll_logic = source[source.index('// Scroll Strip:'):source.index('function positionScrollIndicator')]
        for event in ('pointerdown', 'pointermove', 'pointerup', 'pointercancel', 'lostpointercapture'):
            self.assertIn("addEventListener('" + event + "'", scroll_logic)
        self.assertIn('event.preventDefault()', scroll_logic)
        self.assertIn('setPointerCapture', scroll_logic)
        self.assertIn('releasePointerCapture', scroll_logic)
        self.assertIn('setTimeout(flushScrollDelta, 32)', scroll_logic)
        self.assertIn("socket.emit('mouse_scroll', { dy })", scroll_logic)
        self.assertIn("addEventListener('wheel'", scroll_logic)
        self.assertIn('pendingScrollDelta += delta * scrollSensitivity', scroll_logic)
        self.assertIn('pendingScrollDelta += -event.deltaY * scrollSensitivity', scroll_logic)
        self.assertIn('scrollSensitivityInput.addEventListener', source)
        self.assertIn('touch-action: none', css[css.index('#scroll-strip {'):])
        self.assertIn('grid-template-columns: minmax(0, 1fr) 76px', css)
        self.assertIn("@socketio.on('mouse_scroll')\n@require_socket_session", (ROOT / 'app.py').read_text(encoding='utf-8'))

    def test_optional_scroll_sensitivity_control_cannot_abort_startup(self):
        html = (ROOT / 'templates/index.html').read_text(encoding='utf-8')
        source = (ROOT / 'static/js/main.js').read_text(encoding='utf-8')
        self.assertEqual(html.count('id="scroll-sensitivity"'), 1)
        self.assertIn('let scrollSensitivity = scrollSensitivityInput ? (Number(scrollSensitivityInput.value) || 1.7) : 1.7;', source)
        self.assertIn('if (scrollSensitivityInput) {\n        scrollSensitivityInput.addEventListener', source)
        self.assertIn('if (scrollSensitivityValue) {', source)
        init_order = source.index('connectSocket();\n    fetchStatus();\n    updateScreenStream();')
        self.assertLess(source.index('if (scrollSensitivityInput) {'), init_order)

    def test_screen_and_numpad_responsive_correction_rules_win_the_old_mobile_caps(self):
        html = (ROOT / 'templates/index.html').read_text(encoding='utf-8')
        css = (ROOT / 'static/css/style.css').read_text(encoding='utf-8')
        self.assertIn('id="screen-stage"', html)
        self.assertIn('id="btn-screen-fullscreen"', html)
        self.assertIn('id="btn-screen-popout"', html)
        self.assertIn('height: clamp(280px, 48dvh, 640px)', css)
        self.assertIn('height: min(78vh, 900px); min-height: 460px;', css)
        self.assertIn('grid-template-columns: repeat(4, minmax(0, 1fr));', css)
        self.assertIn('.numpad-grid { grid-template-rows: repeat(5, minmax(52px, auto)); }', css)
        self.assertIn('overscroll-behavior: contain', css)

    def test_refined_visual_theme_uses_local_system_font_stack_and_theme_variables(self):
        html = (ROOT / 'templates/index.html').read_text(encoding='utf-8')
        css = (ROOT / 'static/css/style.css').read_text(encoding='utf-8')
        self.assertNotIn('fonts.googleapis.com', html)
        self.assertIn('--font-main: Manrope, Inter, ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif;', css)
        self.assertIn("'digital-tie-theme'", html)
        self.assertIn('--page-bg: #f4efe6;', css)
        self.assertIn('--page-bg: #17191a;', css)
        self.assertIn('--primary-color: var(--accent);', css)
        self.assertIn('font-family: var(--font-main);', css)
        self.assertIn('html[data-theme="dark"] {', css)

    def test_browser_tools_are_a_main_tab_and_numpad_is_only_under_keyboard(self):
        html = (ROOT / 'templates/index.html').read_text(encoding='utf-8')
        source = (ROOT / 'static/js/main.js').read_text(encoding='utf-8')
        css = (ROOT / 'static/css/style.css').read_text(encoding='utf-8')
        nav = html[html.index('<nav class="bottom-navigation"'):html.index('</nav>')]
        self.assertIn('data-tab="tab-browser"', nav)
        self.assertNotIn('Numpad', nav)
        self.assertIn('<span>Browser Tools</span>', nav)
        self.assertNotIn('id="sheet-browser"', html)
        self.assertIn('id="tab-browser"', html)
        self.assertEqual(html.count('id="browser-url-input"'), 1)
        self.assertEqual(html.count('data-action="scroll_up"'), 1)
        keyboard = html[html.index('id="tab-keyboard"'):html.index('id="tab-browser"')]
        self.assertIn('data-sheet-open="sheet-numpad"', keyboard)
        nav_tabs = re.findall(r'<button class="tab-btn[^\"]*" data-tab="([^"]+)"', nav)
        panes = re.findall(r'<section id="(tab-(?:mouse|keyboard|browser|more))" class="tab-pane view-pane', html)
        self.assertEqual(nav_tabs, panes)
        self.assertIn("tabButtons.forEach(button => button.classList.toggle('active'", source)
        self.assertIn('.view-pane { display: none;', css)
        self.assertIn('.view-pane.active { display: flex; }', css)
        ids = re.findall(r'\bid="([^"]+)"', html)
        self.assertEqual(len(ids), len(set(ids)), 'dashboard markup contains duplicate IDs')
        self.assertIn('overflow-x: hidden', css)
        self.assertIn('@media (max-width: 390px)', css)

    def test_password_change_and_touch_interactions_are_wired_without_secret_storage(self):
        html = (ROOT / 'templates/index.html').read_text(encoding='utf-8')
        source = (ROOT / 'static/js/main.js').read_text(encoding='utf-8')
        self.assertIn('id="change-password-form"', html)
        self.assertEqual(html.count('data-toggle-password='), 3)
        self.assertIn("fetch('/api/change-password'", source)
        self.assertIn("localStorage.setItem(mouseSensitivityStorageKey", source)
        self.assertIn("socket.emit('key_down', payload)", source)
        self.assertIn("socket.emit('key_up', held.payload)", source)
        self.assertIn("btn.addEventListener('pointerup', event => releaseHeldKeyboardKey(event, true, true))", source)
        self.assertIn("btn.addEventListener('pointercancel', event => releaseHeldKeyboardKey(event, true, false, true))", source)
        self.assertIn("btn.addEventListener('lostpointercapture', event => releaseHeldKeyboardKey(event, true, true))", source)
        self.assertIn('const keyboardHoldDelay = 150', source)
        self.assertIn("socket.emit('key_down', payload)", source)
        self.assertIn("socket.emit('key_up', held.payload)", source)
        self.assertIn("if (event.detail !== 0 && suppressedKeyboardClickButton === btn)", source)
        self.assertIn("socket.on('disconnect', () => {\n            releaseHeldKeyboardKey", source)
        self.assertIn('function navigationGestureStartsOnControl', source)
        self.assertIn('Math.abs(dx) < 64', source)

    def test_repeated_login_failures_remain_rate_limited(self):
        statuses = [self.client.post('/api/login', json={'pin': 'wrong'}).status_code for _ in range(6)]
        self.assertEqual(statuses[:5], [401] * 5)
        self.assertEqual(statuses[5], 429)


if __name__ == '__main__':
    unittest.main()
