@php
    $rtl = app()->getLocale() === 'ar';
    $bsLtr = Vite::asset('node_modules/bootstrap/dist/css/bootstrap.min.css');
    $bsRtl = Vite::asset('node_modules/bootstrap/dist/css/bootstrap.rtl.min.css');
@endphp
<!DOCTYPE html>
<html lang="{{ app()->getLocale() }}" dir="{{ $rtl ? 'rtl' : 'ltr' }}">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="csrf-token" content="{{ csrf_token() }}">
    <title inertia>{{ config('app.name') }}</title>
    <link rel="icon" href="/favicon.svg" type="image/svg+xml">
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@400;500;600;700&family=IBM+Plex+Sans+Arabic:wght@400;500;600;700&display=swap" rel="stylesheet">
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
