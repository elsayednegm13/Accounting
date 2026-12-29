@php
    $brand = $brand ?? app(\App\Services\Platform\PlatformCacheService::class)->getPublicBrandingPayload();
    $brandNameAr = $brand['name_ar'] ?? 'أكيورا ستور';
    $brandNameEn = $brand['name_en'] ?? 'Accura Store';
    $brandWebsite = $brand['website_url'] ?? 'https://store-accura.com';
    $brandEmail = $brand['support_email'] ?? 'support@store-accura.com';
    $brandColor = $brand['primary_color'] ?? '#0F766E';
@endphp
<div style="background: #f8fafc; border-top: 1px solid #e2e8f0; padding: 16px 24px; text-align: center; font-size: 12px; color: #64748b;">
    <div style="font-weight: 700; color: #0f172a; margin-bottom: 4px;">
        {{ $brandNameAr }} — {{ $brandNameEn }}
    </div>
    <div>
        <a href="{{ $brandWebsite }}" style="color: {{ $brandColor }}; text-decoration: none;">{{ $brandWebsite }}</a>
        &nbsp;&bull;&nbsp;
        <a href="mailto:{{ $brandEmail }}" style="color: #64748b; text-decoration: none;">{{ $brandEmail }}</a>
    </div>
</div>
