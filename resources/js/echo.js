import Echo from 'laravel-echo';
import Pusher from 'pusher-js';
import axios from 'axios';

window.Pusher = Pusher;

// The server can point browsers at a public WebSocket address (e.g. behind HTTPS / a tunnel)
// without rebuilding: <meta name="reverb" content='{"host":…,"port":…,"scheme":…}'>.
let pub = {};
try { pub = JSON.parse(document.querySelector('meta[name="reverb"]')?.content || '{}'); } catch { pub = {}; }
const ws = {
    host: pub.host || import.meta.env.VITE_REVERB_HOST,
    port: Number(pub.port || import.meta.env.VITE_REVERB_PORT || 443),
    scheme: pub.scheme || import.meta.env.VITE_REVERB_SCHEME || 'https',
};

// Channel auth goes through axios so it always sends the fresh XSRF cookie
// (the <meta> CSRF token goes stale after Inertia logins).
window.Echo = new Echo({
    broadcaster: 'reverb',
    key: import.meta.env.VITE_REVERB_APP_KEY,
    wsHost: ws.host,
    wsPort: ws.port,
    wssPort: ws.port,
    forceTLS: ws.scheme === 'https',
    enabledTransports: ['ws', 'wss'],
    authorizer: (channel) => ({
        authorize: (socketId, callback) => {
            axios.post('/broadcasting/auth', { socket_id: socketId, channel_name: channel.name })
                .then((res) => callback(null, res.data))
                .catch((err) => callback(err));
        },
    }),
});
