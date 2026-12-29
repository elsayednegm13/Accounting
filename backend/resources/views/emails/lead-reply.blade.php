@php
    $brand = $brand ?? app(\App\Services\Platform\PlatformCacheService::class)->getPublicBrandingPayload();
    $primaryColor = $brand['primary_color'] ?? '#0F766E';
@endphp
<!DOCTYPE html>
<html lang="ar">
<head>
    <meta charset="UTF-8">
    <title>{{ $subjectLine }}</title>
</head>
<body style="font-family: 'Segoe UI', Tahoma, Arial, sans-serif; background-color: #f8fafc; margin: 0; padding: 24px; color: #0f172a;">
    <div style="max-width: 620px; margin: 0 auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden;">
        <div style="background: {{ $primaryColor }}; color: #ffffff; padding: 18px 24px;">
            @include('emails.partials.brand-header', ['brand' => $brand])
            <h1 style="margin: 0; font-size: 16px;">{{ $leadNumber }} — {{ $subjectLine }}</h1>
        </div>
        <div dir="rtl" style="padding: 24px; text-align: right; line-height: 1.8;">
            <p style="margin: 0 0 12px;">مرحباً {{ $recipientName }}،</p>
            <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px; padding: 16px; white-space: pre-line;">{{ $replyBody }}</div>
            <p style="margin: 16px 0 0; font-size: 13px; color: #64748b;">مع التحية، {{ $responderName }}</p>
        </div>
        @include('emails.partials.brand-footer', ['brand' => $brand])
    </div>
</body>
</html>
