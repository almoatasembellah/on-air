@php
    $rtl = app()->getLocale() === 'ar';
    $bsLtr = Vite::asset('node_modules/bootstrap/dist/css/bootstrap.min.css');
    $bsRtl = Vite::asset('node_modules/bootstrap/dist/css/bootstrap.rtl.min.css');
@endphp
<!DOCTYPE html>
<html lang="{{ app()->getLocale() }}" dir="{{ $rtl ? 'rtl' : 'ltr' }}" data-bs-theme="dark">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
    <meta name="csrf-token" content="{{ csrf_token() }}">
    <meta name="vapid-key" content="{{ config('webpush.vapid.public_key') }}">
    @if (config('office.reverb_public.host'))
        <meta name="reverb" content="{{ json_encode(config('office.reverb_public')) }}">
    @endif
    <title inertia>{{ config('app.name') }}</title>
    <link rel="icon" href="/favicon.svg" type="image/svg+xml">
    {{-- Installable app (PWA) --}}
    <link rel="manifest" href="/manifest.webmanifest">
    <meta name="theme-color" content="#16181d">
    {{-- Day / Night theme: applied before the page paints, so there is no flash. Saved per device. --}}
    <script>
        (function () {
            var t = null;
            try { t = localStorage.getItem('onair-theme'); } catch (e) {}
            if (t !== 'light' && t !== 'dark') t = window.matchMedia && matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
            var h = document.documentElement;
            h.setAttribute('data-theme', t);
            h.setAttribute('data-bs-theme', t);
            document.querySelector('meta[name="theme-color"]').setAttribute('content', t === 'light' ? '#f3f6fb' : '#16181d');
        })();
    </script>
    <link rel="apple-touch-icon" href="/icons/apple-touch-icon.png">
    <meta name="apple-mobile-web-app-capable" content="yes">
    <meta name="mobile-web-app-capable" content="yes">
    <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
    <meta name="apple-mobile-web-app-title" content="On Air">
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&family=IBM+Plex+Sans+Arabic:wght@400;500;600;700&display=swap" rel="stylesheet">
    {{-- Bootstrap LTR/RTL is swapped at runtime when the language changes. --}}
    <link id="bs-css" rel="stylesheet" href="{{ $rtl ? $bsRtl : $bsLtr }}" data-ltr="{{ $bsLtr }}" data-rtl="{{ $bsRtl }}">
    @viteReactRefresh
    @vite(['resources/css/app.css', 'resources/js/app.jsx', "resources/js/Pages/{$page['component']}.jsx"])
    @inertiaHead
</head>
<body>
    @inertia
</body>
</html>
