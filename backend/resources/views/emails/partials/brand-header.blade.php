@php
    $brand = $brand ?? app(\App\Services\Platform\PlatformCacheService::class)->getPublicBrandingPayload();
    $brandNameAr = $brand['name_ar'] ?? 'أكيورا ستور';
    $brandNameEn = $brand['name_en'] ?? 'Accura Store';
    $brandLogoUrl = $brand['logo_light_url'] ?? null;
@endphp
<div style="display: flex; align-items: center; gap: 10px; margin-bottom: 10px;">
    @if(!empty($brandLogoUrl))
        <img src="{{ $brandLogoUrl }}" alt="{{ $brandNameEn }}" style="max-height: 28px; max-width: 110px; background: #ffffff; border-radius: 6px; padding: 3px 6px; object-fit: contain;" />
    @endif
    <span style="font-size: 13px; font-weight: 700; letter-spacing: 0.01em; opacity: 0.95;">{{ $brandNameAr }} &bull; {{ $brandNameEn }}</span>
</div>
