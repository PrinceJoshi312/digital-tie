document.addEventListener('DOMContentLoaded', () => {
    const form = document.getElementById('login-form');
    const pinInput = document.getElementById('login-pin');
    const error = document.getElementById('login-error');
    const submit = document.getElementById('login-submit');
    const message = document.getElementById('login-message');
    if (new URLSearchParams(location.search).get('password_changed') === '1') {
        message.textContent = 'Password updated. Sign in with your new password.';
    }
    form.addEventListener('submit', async event => {
        event.preventDefault();
        error.textContent = '';
        submit.disabled = true;
        try {
            const response = await fetch('/api/login', {
                method: 'POST', credentials: 'same-origin',
                headers: { 'Content-Type': 'application/json' },
                // Keep the original V1 request field so this client also works
                // if an older launcher process is still serving the login API.
                body: JSON.stringify({ pin: pinInput.value })
            });
            if (response.ok) { location.replace('/'); return; }
            error.textContent = response.status === 429
                ? 'Unable to sign in. Try again later.'
                : 'Unable to sign in. Check your password and try again.';
            pinInput.value = '';
            pinInput.focus();
        } catch (_) {
            error.textContent = 'Unable to sign in right now. Try again.';
        } finally { submit.disabled = false; }
    });
});
