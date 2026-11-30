<?php

return [
    // Time (24h, app timezone) when the end-of-day report notification goes out.
    'report_time' => env('OFFICE_REPORT_TIME', '17:00'),

    // Public WebSocket address browsers use when the app is opened through HTTPS / a tunnel.
    // Leave empty to use the VITE_REVERB_* values baked into the build.
    'reverb_public' => [
        'host' => env('REVERB_PUBLIC_HOST'),
        'port' => env('REVERB_PUBLIC_PORT', 443),
        'scheme' => env('REVERB_PUBLIC_SCHEME', 'https'),
    ],
];
