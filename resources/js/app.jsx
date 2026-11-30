import 'bootstrap-icons/font/bootstrap-icons.css';
import './bootstrap';
import './echo';

import { createInertiaApp } from '@inertiajs/react';
import { createRoot } from 'react-dom/client';
import { resolvePageComponent } from 'laravel-vite-plugin/inertia-helpers';
import gsap from 'gsap';
import { registerServiceWorker } from './lib/pwa';

registerServiceWorker();

// Entrance animations target lists that may be empty (e.g. no meetings today).
gsap.config({ nullTargetWarn: false });

createInertiaApp({
    title: (title) => (title ? `${title} | On Air` : 'On Air'),
    resolve: (name) => resolvePageComponent(`./Pages/${name}.jsx`, import.meta.glob('./Pages/**/*.jsx')),
    setup({ el, App, props }) {
        createRoot(el).render(<App {...props} />);
    },
    progress: { color: '#5df0a8', showSpinner: false },
});
