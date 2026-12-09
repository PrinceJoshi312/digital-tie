import os
import socket
import webbrowser
import logging
from logging.handlers import RotatingFileHandler
import random
import io
import mss
import json
import secrets
import threading
import time
import hmac
from urllib.parse import urlsplit
from functools import wraps
from flask import Flask, render_template, jsonify, request, send_from_directory, Response, redirect, url_for, make_response
from flask_socketio import SocketIO, emit, disconnect
from PIL import Image, ImageDraw
import pyautogui
from werkzeug.security import check_password_hash, generate_password_hash

# Initialize PyAutoGUI safeguards
pyautogui.FAILSAFE = True  # Move mouse to any corner to abort execution
pyautogui.PAUSE = 0.05      # Small pause between GUI actions

# Try to import pycaw for Windows volume control
HAS_PYCAW = False
try:
    from ctypes import cast, POINTER
    from comtypes import CLSCTX_ALL
    from pycaw.pycaw import AudioUtilities, IAudioEndpointVolume
    HAS_PYCAW = True
except Exception as e:
    print(f"Warning: Could not import pycaw. System volume control might fall back to keys. Error: {e}")

AUTH_CONFIG_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), '.digital_tie_auth.json')
try:
    with open(AUTH_CONFIG_PATH, 'r', encoding='utf-8') as f:
        AUTH_CONFIG = json.load(f)
    PIN = str(AUTH_CONFIG.get('pin', ''))
    PASSWORD_HASH = AUTH_CONFIG.get('password_hash')
    FLASK_SECRET_KEY = str(AUTH_CONFIG['secret_key'])
    if (not PIN and not PASSWORD_HASH) or len(FLASK_SECRET_KEY) < 32:
        raise ValueError('Authentication configuration is incomplete')
except (OSError, ValueError, KeyError, TypeError, json.JSONDecodeError) as exc:
    raise RuntimeError('Secure authentication configuration is missing or invalid.') from exc
SESSION_LIFETIME_SECONDS = 8 * 60 * 60
DASHBOARD_GRANT_LIFETIME_SECONDS = 60
LOGIN_WINDOW_SECONDS = 15 * 60
LOGIN_MAX_ATTEMPTS = 5
PORT = 5000         # Default fallback Port
LAST_KNOWN_VOLUME = 50  # Global variable to track estimated volume for keypress fallback


config_file_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'config.json')
if os.path.exists(config_file_path):
    try:
        with open(config_file_path, 'r') as f:
            config = json.load(f)
            PORT = int(config.get('port', PORT))
    except Exception as e:
        print(f"Warning: Failed to load config.json, using defaults. Error: {e}")

app = Flask(__name__, template_folder='templates', static_folder='static')
app.config['SECRET_KEY'] = FLASK_SECRET_KEY
app.config['SESSION_COOKIE_HTTPONLY'] = True
app.config['SESSION_COOKIE_SAMESITE'] = 'Strict'
app.config['SESSION_COOKIE_SECURE'] = False  # Local HTTP is supported; HTTPS requests force Secure below.
socketio = SocketIO(app)

SESSION_COOKIE_NAME = 'dt_session'
DASHBOARD_GRANT_COOKIE_NAME = 'dt_dashboard_grant'
_sessions = {}  # opaque session id -> absolute expiration timestamp
_dashboard_grants = {}  # one-use grant -> (session id, absolute expiration)
_socket_sessions = {}  # Socket.IO sid -> authenticated session id
_auth_lock = threading.RLock()
_login_attempts = {}  # remote address -> recent failed login timestamps
_held_socket_keys = {}  # Socket.IO sid -> hold identity -> physical sequence (empty for controlled repeat)
_held_key_counts = {}  # physical key -> number of active authenticated holds

# Windows does not auto-repeat synthetic PyAutoGUI keyDown events. These keys
# use authenticated, hold-scoped key_press pulses instead of a physical hold.
CONTROLLED_REPEAT_KEYS = frozenset({
    'backspace', 'space', 'enter', 'esc', 'tab', 'delete', 'insert', 'home', 'end', 'pageup', 'pagedown',
    'up', 'down', 'left', 'right',
    'num0', 'num1', 'num2', 'num3', 'num4', 'num5', 'num6', 'num7', 'num8', 'num9',
    'decimal', 'divide', 'multiply', 'subtract', 'add',
    'f1', 'f2', 'f3', 'f4', 'f5', 'f6', 'f7', 'f8', 'f9', 'f10', 'f11', 'f12',
})

def _credential_matches(candidate):
    if not isinstance(candidate, str):
        return False
    with _auth_lock:
        if PASSWORD_HASH:
            try:
                return check_password_hash(PASSWORD_HASH, candidate)
            except (ValueError, TypeError):
                return False
        return bool(PIN) and hmac.compare_digest(candidate, PIN)

def _persist_password_hash(password_hash):
    """Atomically replace the legacy PIN config with a one-way password hash."""
    global AUTH_CONFIG, PIN, PASSWORD_HASH
    updated = {'secret_key': FLASK_SECRET_KEY, 'password_hash': password_hash}
    temp_path = AUTH_CONFIG_PATH + '.tmp'
    fd = os.open(temp_path, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    try:
        with os.fdopen(fd, 'w', encoding='utf-8') as stream:
            json.dump(updated, stream)
            stream.flush()
            os.fsync(stream.fileno())
        os.replace(temp_path, AUTH_CONFIG_PATH)
    except Exception:
        try:
            os.unlink(temp_path)
        except OSError:
            pass
        raise
    AUTH_CONFIG = updated
    PIN = ''
    PASSWORD_HASH = password_hash

def _same_origin_post():
    origin = request.headers.get('Origin')
    referer = request.headers.get('Referer')
    source = origin or referer
    if not source:
        return False
    try:
        parsed = urlsplit(source)
        return parsed.scheme in {'http', 'https'} and parsed.netloc.lower() == request.host.lower()
    except (TypeError, ValueError):
        return False

def _release_key_sequence_locked(keys):
    """Drop one hold's key references and release physical keys no longer held."""
    for key in reversed(keys):
        count = _held_key_counts.get(key, 0)
        if count > 1:
            _held_key_counts[key] = count - 1
        elif count == 1:
            _held_key_counts.pop(key, None)
            try:
                key_hold_logger.info('PyAutoGUI keyUp starting: key=%s', key)
                pyautogui.keyUp(key)
                key_hold_logger.info('PyAutoGUI keyUp succeeded: key=%s', key)
            except Exception:
                key_hold_logger.exception('PyAutoGUI keyUp failed: key=%s', key)


def _release_held_socket_keys(socket_sid):
    with _auth_lock:
        holds = _held_socket_keys.pop(socket_sid, {})
        for keys in holds.values():
            _release_key_sequence_locked(keys)


def _parse_key_hold(data):
    if not isinstance(data, dict):
        return None
    key = data.get('key')
    modifiers = data.get('modifiers', [])
    if not isinstance(key, str) or not key or not isinstance(modifiers, (list, tuple)):
        return None
    if any(not isinstance(modifier, str) or not modifier for modifier in modifiers):
        return None
    modifiers = tuple(dict.fromkeys(modifiers))
    allowed_modifiers = {'ctrl', 'alt', 'shift', 'win'}
    allowed_keys = {
        'space', 'enter', 'esc', 'backspace', 'shift', 'ctrl', 'alt', 'win', 'capslock',
        'up', 'down', 'left', 'right', 'tab', 'delete', 'insert', 'home', 'end', 'pageup', 'pagedown',
        'numlock', 'divide', 'multiply', 'subtract', 'add', 'num0', 'num1', 'num2', 'num3', 'num4',
        'num5', 'num6', 'num7', 'num8', 'num9', 'decimal',
        'f1', 'f2', 'f3', 'f4', 'f5', 'f6', 'f7', 'f8', 'f9', 'f10', 'f11', 'f12', 'd'
    }
    if key not in allowed_keys or any(modifier not in allowed_modifiers for modifier in modifiers):
        return None
    keys = tuple(dict.fromkeys((*modifiers, key)))
    return (key, modifiers), keys


def _revoke_all_sessions():
    with _auth_lock:
        socket_sids = list(_socket_sessions)
        held_sids = list(_held_socket_keys)
        _sessions.clear()
        _dashboard_grants.clear()
        _socket_sessions.clear()
    for sid in held_sids:
        _release_held_socket_keys(sid)
    for sid in socket_sids:
        try:
            socketio.server.disconnect(sid, namespace='/')
        except Exception:
            pass

def _valid_session(session_id):
    if not session_id:
        return False
    now = time.time()
    with _auth_lock:
        expires_at = _sessions.get(session_id)
        if expires_at is None:
            return False
        if expires_at <= now:
            _sessions.pop(session_id, None)
            return False
        return True

def _cookie_secure():
    forced = os.environ.get('DIGITAL_TIE_COOKIE_SECURE', '').strip().lower()
    return request.is_secure or forced in {'1', 'true', 'yes'}

def _revoke_session(session_id):
    if not session_id:
        return
    with _auth_lock:
        _sessions.pop(session_id, None)
        for grant, (owner, _) in list(_dashboard_grants.items()):
            if owner == session_id:
                _dashboard_grants.pop(grant, None)
        socket_sids = [sid for sid, active_id in _socket_sessions.items() if active_id == session_id]
        for sid in socket_sids:
            _socket_sessions.pop(sid, None)
    for sid in socket_sids:
        try:
            socketio.server.disconnect(sid, namespace='/')
        except Exception:
            pass

def _clear_auth_cookies(response):
    response.delete_cookie(SESSION_COOKIE_NAME, path='/', httponly=True,
                          secure=_cookie_secure(), samesite='Strict')
    response.delete_cookie(DASHBOARD_GRANT_COOKIE_NAME, path='/', httponly=True,
                          secure=_cookie_secure(), samesite='Strict')
    return response

def require_session(f):
    @wraps(f)
    def decorated(*args, **kwargs):
        if not _valid_session(request.cookies.get(SESSION_COOKIE_NAME)):
            return jsonify({'success': False, 'error': 'Authentication required'}), 401
        return f(*args, **kwargs)
    return decorated

def require_socket_session(f):
    @wraps(f)
    def decorated(*args, **kwargs):
        traced_event = f.__name__ in {'handle_key_press', 'handle_key_down', 'handle_key_up'}
        event_name = {
            'handle_key_press': 'key_press',
            'handle_key_down': 'key_down',
            'handle_key_up': 'key_up',
        }.get(f.__name__)
        if traced_event:
            key_hold_logger.info('Socket.IO event received: %s', event_name)
        with _auth_lock:
            session_id = _socket_sessions.get(request.sid)
        if not _valid_session(session_id):
            if traced_event:
                key_hold_logger.warning('Authentication/session guard rejected: %s', event_name)
            with _auth_lock:
                _socket_sessions.pop(request.sid, None)
            disconnect()
            return None
        if traced_event:
            key_hold_logger.info('Authentication/session guard accepted: %s', event_name)
        return f(*args, **kwargs)
    return decorated

@app.after_request
def prevent_frontend_cache(response):
    """Keep the development page and service worker fresh in the browser."""
    if request.path in {'/', '/login', '/sw.js'} or request.path.startswith('/api/'):
        response.headers['Cache-Control'] = 'no-store, no-cache, must-revalidate, max-age=0'
        response.headers['Pragma'] = 'no-cache'
        response.headers['Expires'] = '0'
    return response

# Configure logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)
key_hold_logger = logging.getLogger('digital_tie.key_hold_diagnostics')
key_hold_logger.setLevel(logging.INFO)
key_hold_logger.propagate = False
if not any(getattr(handler, '_digital_tie_key_hold_file', False) for handler in key_hold_logger.handlers):
    try:
        diagnostic_log_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'key-hold-diagnostics.log')
        diagnostic_handler = RotatingFileHandler(
            diagnostic_log_path, maxBytes=1_000_000, backupCount=2, encoding='utf-8'
        )
        diagnostic_handler._digital_tie_key_hold_file = True
        diagnostic_handler.setFormatter(logging.Formatter('%(asctime)s %(levelname)s %(message)s'))
        key_hold_logger.addHandler(diagnostic_handler)
        key_hold_logger.info('diagnostics initialized; pid=%s app=%s', os.getpid(), os.path.abspath(__file__))
    except OSError:
        logger.exception('Could not initialize the temporary keyboard diagnostics file.')

# --- Authentication Decorator ---

from flask import send_from_directory

@app.route('/sw.js')
def service_worker():
    return send_from_directory('.', 'sw.js', mimetype='application/javascript')




# --- Helper Functions ---

def get_local_ip():
    """Get local IP address of the machine."""
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        s.connect(('10.255.255.255', 1))
        IP = s.getsockname()[0]
    except Exception:
        IP = '127.0.0.1'
    finally:
        s.close()
    return IP

def get_volume_interface():
    """Retrieve PyCaw volume interface on Windows, initializing COM for the current thread."""
    if not HAS_PYCAW:
        return None
    try:
        # Crucial for Windows: Flask requests run in a thread pool. 
        # COM library requires CoInitialize on every thread that accesses COM interfaces.
        import comtypes
        try:
            comtypes.CoInitialize()
        except Exception:
            pass  # Already initialized on this thread
            
        devices = AudioUtilities.GetSpeakers()
        interface = devices.Activate(IAudioEndpointVolume._iid_, CLSCTX_ALL, None)
        return cast(interface, POINTER(IAudioEndpointVolume))
    except Exception as e:
        logger.error(f"Error getting volume interface: {e}")
        return None

def _draw_stream_cursor(img, monitor, cursor_position):
    """Draw the real desktop pointer into a scaled stream frame (MSS Win32 omits it)."""
    if cursor_position is None:
        return
    cursor_x, cursor_y = cursor_position
    local_x = cursor_x - monitor['left']
    local_y = cursor_y - monitor['top']
    if not (0 <= local_x < monitor['width'] and 0 <= local_y < monitor['height']):
        return

    x = round(local_x * img.width / monitor['width'])
    y = round(local_y * img.height / monitor['height'])
    scale = max(0.7, min(1.15, min(img.width / 480, img.height / 300)))
    width = round(18 * scale)
    height = round(27 * scale)
    points = [
        (x, y), (x, y + height),
        (x + round(width * 0.25), y + round(height * 0.72)),
        (x + round(width * 0.42), y + height),
        (x + round(width * 0.60), y + round(height * 0.92)),
        (x + round(width * 0.45), y + round(height * 0.66)),
        (x + width, y + round(height * 0.66))
    ]
    draw = ImageDraw.Draw(img)
    draw.polygon(points, fill='#ffffff', outline='#101820', width=max(1, round(2 * scale)))


def gen_frames():
    """Generate JPEG frames from laptop screen capture for MJPEG stream."""
    with mss.mss() as sct:
        # Get primary monitor details
        monitor = sct.monitors[1] if len(sct.monitors) > 1 else sct.monitors[0]
        
        while True:
            try:
                # Capture the screen (extremely fast using mss)
                sct_img = sct.grab(monitor)
                
                # Convert raw pixels to PIL Image for compression/resizing
                img = Image.frombytes("RGB", sct_img.size, sct_img.bgra, "raw", "BGRX")
                
                # Downscale screen size to save bandwidth and improve performance on mobile (640px width)
                img.thumbnail((640, 480))

                # MSS's with_cursor option is Linux-only; use PyAutoGUI's live
                # desktop coordinates and scale them into this thumbnail.
                try:
                    _draw_stream_cursor(img, monitor, pyautogui.position())
                except Exception:
                    # Cursor overlay must never interrupt the authenticated screen stream.
                    pass
                
                # Compress to JPEG with lower quality for fast delivery
                buf = io.BytesIO()
                img.save(buf, format='JPEG', quality=30)
                frame = buf.getvalue()
                
                # Yield the multipart frame
                yield (b'--frame\r\n'
                       b'Content-Type: image/jpeg\r\n\r\n' + frame + b'\r\n')
            except Exception as e:
                logger.error(f"Error capturing frame: {e}")
                
            # Cap at roughly 12 FPS to prevent CPU/network saturation
            socketio.sleep(0.08)

# --- Static File Endpoints for PWA Support ---

@app.route('/manifest.json')
def serve_manifest():
    """Serve the PWA manifest file from the static/root directory."""
    return send_from_directory('static', 'manifest.json', mimetype='application/json')

# --- REST API Endpoints ---

@app.route('/login')
def login_page():
    return render_template('login.html')

@app.route('/')
def index():
    """Serve the dashboard only once per successful PIN login."""
    session_id = request.cookies.get(SESSION_COOKIE_NAME)
    grant_id = request.cookies.get(DASHBOARD_GRANT_COOKIE_NAME)
    session_valid = _valid_session(session_id)
    now = time.time()
    with _auth_lock:
        grant = _dashboard_grants.pop(grant_id, None) if grant_id else None
    grant_valid = bool(grant and grant[0] == session_id and grant[1] > now)
    if session_valid and grant_valid:
        response = make_response(render_template('index.html'))
        response.delete_cookie(DASHBOARD_GRANT_COOKIE_NAME, path='/', httponly=True,
                               secure=_cookie_secure(), samesite='Strict')
        return response

    # A refresh or new dashboard navigation without a fresh grant revokes the old session.
    if session_id:
        _revoke_session(session_id)
    return _clear_auth_cookies(redirect(url_for('login_page')))

@app.route('/api/login', methods=['POST'])
def login():
    body = request.get_json(silent=True)
    submitted_password = body.get('password', body.get('pin', '')) if isinstance(body, dict) else ''
    remote = request.remote_addr or 'unknown'
    now = time.time()
    with _auth_lock:
        attempts = [stamp for stamp in _login_attempts.get(remote, [])
                    if stamp > now - LOGIN_WINDOW_SECONDS]
        if len(attempts) >= LOGIN_MAX_ATTEMPTS:
            _login_attempts[remote] = attempts
            return jsonify({'success': False, 'error': 'Unable to sign in. Try again later.'}), 429
        attempts.append(now)
        _login_attempts[remote] = attempts

    if not _credential_matches(submitted_password):
        return jsonify({'success': False, 'error': 'Unable to sign in.'}), 401

    old_session = request.cookies.get(SESSION_COOKIE_NAME)
    if old_session:
        _revoke_session(old_session)
    session_id = secrets.token_urlsafe(32)
    grant_id = secrets.token_urlsafe(32)
    with _auth_lock:
        # Recheck while issuing the session so a concurrent password update
        # cannot let a just-revoked old credential create a new session.
        if not _credential_matches(submitted_password):
            return jsonify({'success': False, 'error': 'Unable to sign in.'}), 401
        _sessions[session_id] = now + SESSION_LIFETIME_SECONDS
        _dashboard_grants[grant_id] = (session_id, now + DASHBOARD_GRANT_LIFETIME_SECONDS)
        _login_attempts.pop(remote, None)

    response = jsonify({'success': True})
    response.set_cookie(SESSION_COOKIE_NAME, session_id, max_age=SESSION_LIFETIME_SECONDS,
                        httponly=True, secure=_cookie_secure(), samesite='Strict', path='/')
    response.set_cookie(DASHBOARD_GRANT_COOKIE_NAME, grant_id,
                        max_age=DASHBOARD_GRANT_LIFETIME_SECONDS, httponly=True,
                        secure=_cookie_secure(), samesite='Strict', path='/')
    return response

@app.route('/api/change-password', methods=['POST'])
@require_session
def change_password():
    if not request.is_json or not _same_origin_post():
        return jsonify({'success': False, 'error': 'Same-origin request required.'}), 403
    body = request.get_json(silent=True)
    if not isinstance(body, dict):
        return jsonify({'success': False, 'error': 'Invalid request.'}), 400
    current_password = body.get('current_password', '')
    new_password = body.get('new_password', '')
    confirm_password = body.get('confirm_password', '')
    if not all(isinstance(value, str) for value in (current_password, new_password, confirm_password)):
        return jsonify({'success': False, 'error': 'Invalid password values.'}), 400
    if new_password != confirm_password:
        return jsonify({'success': False, 'error': 'New passwords do not match.'}), 400
    if len(new_password) < 8 or len(new_password) > 128:
        return jsonify({'success': False, 'error': 'New password must be between 8 and 128 characters.'}), 400
    try:
        with _auth_lock:
            if not _credential_matches(current_password):
                return jsonify({'success': False, 'error': 'Current password is incorrect.'}), 401
            password_hash = generate_password_hash(new_password, method='scrypt')
            _persist_password_hash(password_hash)
            _revoke_all_sessions()
    except Exception:
        logger.exception('Password update failed.')
        return jsonify({'success': False, 'error': 'Unable to update password right now.'}), 500
    response = jsonify({'success': True, 'reauthenticate': True})
    return _clear_auth_cookies(response)

@app.route('/api/session', methods=['GET'])
@require_session
def session_status():
    return jsonify({'authenticated': True, 'expires_in': SESSION_LIFETIME_SECONDS})

@app.route('/api/logout', methods=['POST'])
@require_session
def logout():
    _revoke_session(request.cookies.get(SESSION_COOKIE_NAME))
    return _clear_auth_cookies(jsonify({'success': True}))

@app.route('/api/screen_stream')
@require_session
def screen_stream():
    """Stream frames only to a browser with a valid session cookie."""
    return Response(gen_frames(), mimetype='multipart/x-mixed-replace; boundary=frame')

@app.route('/api/status', methods=['GET'])
@require_session
def get_status():
    """Return status of the system, including volume and network details."""
    global LAST_KNOWN_VOLUME
    volume_level = LAST_KNOWN_VOLUME
    is_muted = False
    
    vol_interface = get_volume_interface()
    if vol_interface:
        try:
            volume_level = int(round(vol_interface.GetMasterVolumeLevelScalar() * 100))
            LAST_KNOWN_VOLUME = volume_level
            is_muted = vol_interface.GetMute() == 1
        except Exception as e:
            logger.error(f"Error reading volume level: {e}")

    return jsonify({
        'status': 'online',
        'ip': get_local_ip(),
        'volume': volume_level,
        'muted': is_muted,
        'pycaw_active': HAS_PYCAW and vol_interface is not None
    })

@app.route('/api/volume', methods=['POST'])
@require_session
def control_volume():
    """Control volume (set scalar level or mute/unmute) with robust keypress fallbacks."""
    global LAST_KNOWN_VOLUME
    data = request.json or {}
    action = data.get('action')
    value = data.get('value') # percentage: 0 to 100

    vol_interface = get_volume_interface()
    
    if vol_interface:
        try:
            if action == 'set' and value is not None:
                val_scalar = max(0.0, min(100.0, float(value))) / 100.0
                vol_interface.SetMasterVolumeLevelScalar(val_scalar, None)
                LAST_KNOWN_VOLUME = int(value)
                logger.info(f"Volume set to {value}%")
            elif action == 'mute':
                vol_interface.SetMute(1, None)
                logger.info("Volume muted")
            elif action == 'unmute':
                vol_interface.SetMute(0, None)
                logger.info("Volume unmuted")
            elif action == 'toggle_mute':
                current_mute = vol_interface.GetMute()
                new_mute = 0 if current_mute == 1 else 1
                vol_interface.SetMute(new_mute, None)
                logger.info(f"Mute toggled to: {new_mute == 1}")
            return jsonify({'success': True, 'volume': int(round(vol_interface.GetMasterVolumeLevelScalar() * 100)), 'muted': vol_interface.GetMute() == 1})
        except Exception as e:
            logger.error(f"Error setting volume with pycaw: {e}. Dropping to fallback.")
            
    # Fallback to keypress simulation if COM / PyCaw fails
    if action == 'set' and value is not None:
        try:
            target_volume = int(value)
            diff = target_volume - LAST_KNOWN_VOLUME
            if diff > 0:
                steps = int(round(diff / 2)) # volumeup usually increases by 2%
                for _ in range(steps):
                    pyautogui.press('volumeup')
            elif diff < 0:
                steps = int(round(abs(diff) / 2))
                for _ in range(steps):
                    pyautogui.press('volumedown')
            LAST_KNOWN_VOLUME = target_volume
            logger.info(f"Fallback keypress: Volume changed by {diff} to target {target_volume}%")
        except Exception as e:
            logger.error(f"Fallback set volume failed: {e}")
    elif action == 'mute' or action == 'unmute' or action == 'toggle_mute':
        pyautogui.press('volumemute')
    elif action == 'up':
        pyautogui.press('volumeup')
        LAST_KNOWN_VOLUME = min(100, LAST_KNOWN_VOLUME + 2)
    elif action == 'down':
        pyautogui.press('volumedown')
        LAST_KNOWN_VOLUME = max(0, LAST_KNOWN_VOLUME - 2)
        
    # Return values
    return jsonify({
        'success': True, 
        'fallback': True, 
        'volume': LAST_KNOWN_VOLUME, 
        'muted': action == 'mute'
    })


@app.route('/api/media', methods=['POST'])
@require_session
def control_media():
    """Execute keyboard commands for media controls."""
    data = request.json or {}
    action = data.get('action') # 'play_pause', 'next', 'prev', 'stop'

    media_map = {
        'play_pause': 'playpause',
        'next': 'nexttrack',
        'prev': 'prevtrack',
        'stop': 'stoptrack'
    }

    if action in media_map:
        pyautogui.press(media_map[action])
        logger.info(f"Media action executed: {action}")
        return jsonify({'success': True})
    return jsonify({'success': False, 'error': 'Invalid media action'}), 400

@app.route('/api/browser', methods=['POST'])
@require_session
def control_browser():
    """Execute browser-specific actions."""
    data = request.json or {}
    action = data.get('action') # 'open', 'new_tab', 'close_tab', 'next_tab', 'prev_tab', 'fullscreen', 'scroll_up', 'scroll_down'
    url = data.get('url', '')

    try:
        if action == 'open':
            if url:
                # Add protocol if missing
                if not url.startswith('http://') and not url.startswith('https://'):
                    # If it doesn't look like a URL, do a Google search
                    if '.' not in url or ' ' in url:
                        url = f"https://www.google.com/search?q={url.replace(' ', '+')}"
                    else:
                        url = 'https://' + url
                webbrowser.open(url)
            else:
                # Open default empty page/browser
                webbrowser.open('about:blank')
            logger.info(f"Browser opened with url: {url}")
            
        elif action == 'new_tab':
            pyautogui.hotkey('ctrl', 't')
        elif action == 'close_tab':
            pyautogui.hotkey('ctrl', 'w')
        elif action == 'next_tab':
            pyautogui.hotkey('ctrl', 'tab')
        elif action == 'prev_tab':
            pyautogui.hotkey('ctrl', 'shift', 'tab')
        elif action == 'fullscreen':
            pyautogui.press('f11')
        elif action == 'scroll_up':
            pyautogui.scroll(400) # Scroll up
        elif action == 'scroll_down':
            pyautogui.scroll(-400) # Scroll down
        else:
            return jsonify({'success': False, 'error': 'Invalid browser action'}), 400
            
        return jsonify({'success': True})
    except Exception as e:
        logger.error(f"Error executing browser action {action}: {e}")
        return jsonify({'success': False, 'error': str(e)}), 500

# --- WebSockets for Real-time Controls (Trackpad / Keyboard) ---

@socketio.on('connect')
def handle_connect(auth=None):
    """Authenticate Socket.IO with the same HttpOnly session cookie as HTTP."""
    session_id = request.cookies.get(SESSION_COOKIE_NAME)
    if not _valid_session(session_id):
        return False
    with _auth_lock:
        _socket_sessions[request.sid] = session_id
    emit('status_response', {'connected': True})

@socketio.on('disconnect')
def handle_disconnect():
    with _auth_lock:
        _socket_sessions.pop(request.sid, None)
    _release_held_socket_keys(request.sid)
    logger.info("Client disconnected")

@socketio.on('mouse_move')
@require_socket_session
def handle_mouse_move(data):
    """Move the mouse cursor relatively."""
    dx = data.get('dx', 0)
    dy = data.get('dy', 0)
    sensitivity = data.get('sensitivity', 1.0)
    
    try:
        pyautogui.moveRel(dx * sensitivity, dy * sensitivity)
    except Exception as e:
        logger.error(f"Mouse move error: {e}")

@socketio.on('mouse_click')
@require_socket_session
def handle_mouse_click(data):
    """Click mouse button."""
    button = data.get('button', 'left') # 'left', 'right', 'double'
    try:
        if button == 'left':
            pyautogui.click()
        elif button == 'right':
            pyautogui.rightClick()
        elif button == 'middle':
            pyautogui.middleClick()
        elif button == 'double':
            pyautogui.doubleClick()
        logger.info(f"Mouse click: {button}")
    except Exception as e:
        logger.error(f"Mouse click error: {e}")

@socketio.on('mouse_scroll')
@require_socket_session
def handle_mouse_scroll(data):
    """Scroll mouse wheel."""
    dy = data.get('dy', 0) # pixels/amount to scroll
    try:
        pyautogui.scroll(int(dy))
    except Exception as e:
        logger.error(f"Mouse scroll error: {e}")

@socketio.on('key_press')
@require_socket_session
def handle_key_press(data):
    """Press standard hotkeys or system keys."""
    key = data.get('key')
    modifiers = data.get('modifiers', []) # e.g. ['ctrl', 'shift']
    
    key_hold_logger.info('key_press PyAutoGUI action starting: key=%s modifiers=%s', key, modifiers)
    try:
        if modifiers:
            pyautogui.hotkey(*modifiers, key)
            logger.info(f"Hotkey executed: {modifiers} + {key}")
        else:
            pyautogui.press(key)
            logger.info(f"Key pressed: {key}")
        key_hold_logger.info('key_press PyAutoGUI action succeeded: key=%s', key)
    except Exception as e:
        key_hold_logger.exception('key_press PyAutoGUI action failed: key=%s', key)
        logger.error(f"Key press error: {e}")

@socketio.on('key_down')
@require_socket_session
def handle_key_down(data):
    """Start an authenticated key hold or a controlled-repeat key press."""
    parsed_hold = _parse_key_hold(data)
    if parsed_hold is None:
        key_hold_logger.warning('key_down rejected: invalid key payload')
        return
    hold_id, keys = parsed_hold
    key, modifiers = hold_id
    controlled_repeat = not modifiers and key in CONTROLLED_REPEAT_KEYS
    acquired = []
    with _auth_lock:
        held_keys = _held_socket_keys.setdefault(request.sid, {})
        if hold_id in held_keys:
            key_hold_logger.info('duplicate key_down ignored: key=%s', hold_id[0])
            return
        if controlled_repeat:
            # Track the hold even though each repeat is a discrete key press.
            # key_repeat checks this entry, and key_up/disconnect removes it.
            held_keys[hold_id] = ()
            try:
                key_hold_logger.info('controlled-repeat initial press starting: key=%s', key)
                pyautogui.press(key)
                key_hold_logger.info('controlled-repeat initial press succeeded: key=%s', key)
            except Exception:
                held_keys.pop(hold_id, None)
                if not held_keys:
                    _held_socket_keys.pop(request.sid, None)
                key_hold_logger.exception('controlled-repeat initial press failed: key=%s', key)
            return
        held_keys[hold_id] = keys
        attempted_key = None
        try:
            for key in keys:
                count = _held_key_counts.get(key, 0)
                if count == 0:
                    attempted_key = key
                    key_hold_logger.info('PyAutoGUI keyDown starting: key=%s', key)
                    pyautogui.keyDown(key)
                    key_hold_logger.info('PyAutoGUI keyDown succeeded: key=%s', key)
                    attempted_key = None
                _held_key_counts[key] = count + 1
                acquired.append(key)
        except Exception:
            held_keys.pop(hold_id, None)
            if not held_keys:
                _held_socket_keys.pop(request.sid, None)
            _release_key_sequence_locked(acquired)
            if attempted_key is not None:
                try:
                    pyautogui.keyUp(attempted_key)
                except Exception:
                    key_hold_logger.exception('Failed to release a key after a hold error.')
            key_hold_logger.exception('key_down action failed')


@socketio.on('key_repeat')
@require_socket_session
def handle_key_repeat(data):
    """Repeat only an eligible key whose authenticated pointer hold is active."""
    parsed_hold = _parse_key_hold(data)
    if parsed_hold is None:
        key_hold_logger.warning('key_repeat rejected: invalid key payload')
        return
    hold_id, _ = parsed_hold
    key, modifiers = hold_id
    if modifiers or key not in CONTROLLED_REPEAT_KEYS:
        key_hold_logger.warning('key_repeat rejected: key is not controlled-repeat eligible')
        return

    with _auth_lock:
        held_keys = _held_socket_keys.get(request.sid, {})
        if hold_id not in held_keys or held_keys[hold_id] != ():
            key_hold_logger.info('key_repeat ignored: no matching active hold for key=%s', key)
            return
        try:
            pyautogui.press(key)
        except Exception:
            key_hold_logger.exception('controlled-repeat press failed: key=%s', key)

@socketio.on('key_up')
@require_socket_session
def handle_key_up(data):
    """Release a previously held key or modifier chord, once."""
    parsed_hold = _parse_key_hold(data)
    if parsed_hold is None:
        key_hold_logger.warning('key_up rejected: invalid key payload')
        return
    hold_id, _ = parsed_hold
    with _auth_lock:
        held_keys = _held_socket_keys.get(request.sid, {})
        keys = held_keys.pop(hold_id, None)
        if keys is None:
            key_hold_logger.info('unmatched key_up ignored: key=%s', hold_id[0])
            return
        if not held_keys:
            _held_socket_keys.pop(request.sid, None)
        _release_key_sequence_locked(keys)
        key_hold_logger.info('key_up released: key=%s', hold_id[0])

@socketio.on('text_input')
@require_socket_session
def handle_text_input(data):
    """Type out full text strings on the laptop."""
    text = data.get('text', '')
    try:
        if text:
            pyautogui.write(text)
            logger.info(f"Typed text: {text}")
    except Exception as e:
        logger.error(f"Text typing error: {e}")

if __name__ == '__main__':
    # Determine local IP to print instruction on console
    ip = get_local_ip()
    print("\n" + "="*50)
    print(f"DIGITAL TIE REMOTE SERVER RUNNING!")
    print(f"To control your laptop from your phone, connect to:")
    print(f"--> http://{ip}:{PORT} <--")
    print(f"Make sure both devices are on the same Wi-Fi network.")
    print("="*50 + "\n")
    
    socketio.run(app, host='0.0.0.0', port=PORT, debug=False, allow_unsafe_werkzeug=True)
