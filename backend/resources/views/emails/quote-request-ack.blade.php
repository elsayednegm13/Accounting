@php
    $brand = $brand ?? app(\App\Services\Platform\PlatformCacheService::class)->getPublicBrandingPayload();
    $primaryColor = $brand['primary_color'] ?? '#0F766E';
@endphp
<!DOCTYPE html>
<html lang="ar">
<head>
    <meta charset="UTF-8">
    <title>{{ $leadNumber }}</title>
</head>
<body style="font-family: 'Segoe UI', Tahoma, Arial, sans-serif; background-color: #f8fafc; margin: 0; padding: 24px; color: #0f172a;">
    <div style="max-width: 620px; margin: 0 auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden;">
        <div style="background: {{ $primaryColor }}; color: #ffffff; padding: 18px 24px;">
            @include('emails.partials.brand-header', ['brand' => $brand])
            <h1 style="margin: 0; font-size: 17px;">رقم الطلب: {{ $leadNumber }}</h1>
        </div>
        <div dir="rtl" style="padding: 24px; border-bottom: 1px solid #e2e8f0; text-align: right; line-height: 1.8;">
            <p style="margin: 0 0 10px;">مرحباً {{ $requesterName }}@if($companyName) ({{ $companyName }})@endif،</p>
            <p style="margin: 0;">{{ $autoReplyAr }}</p>
        </div>
        <div dir="ltr" style="padding: 24px; text-align: left; line-height: 1.6;">
            <p style="margin: 0 0 10px;">Hello {{ $requesterName }}@if($companyName) ({{ $companyName }})@endif,</p>
            <p style="margin: 0;">{{ $autoReplyEn }}</p>
        </div>
        @include('emails.partials.brand-footer', ['brand' => $brand])
    </div>
</body>
</html>
