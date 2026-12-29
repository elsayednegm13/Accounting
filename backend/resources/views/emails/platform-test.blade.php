@php
    $brand = $brand ?? app(\App\Services\Platform\PlatformCacheService::class)->getPublicBrandingPayload();
    $primaryColor = $brand['primary_color'] ?? '#0F766E';
@endphp
<!DOCTYPE html>
<html lang="ar">
<head>
    <meta charset="UTF-8">
    <title>اختبار خدمة البريد — {{ $brand['name_ar'] ?? 'أكيورا ستور' }}</title>
</head>
<body style="font-family: 'Segoe UI', Tahoma, Arial, sans-serif; background-color: #f8fafc; margin: 0; padding: 24px; color: #0f172a;">
    <div style="max-width: 580px; margin: 0 auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden;">
        <div style="background: {{ $primaryColor }}; color: #ffffff; padding: 18px 24px;">
            @include('emails.partials.brand-header', ['brand' => $brand])
            <h1 style="margin: 0; font-size: 16px;">اختبار خدمة البريد الإلكتروني | Email Delivery Test</h1>
        </div>
        <div style="padding: 24px;">
            <div dir="rtl" style="text-align: right; margin-bottom: 16px; border-bottom: 1px solid #e2e8f0; padding-bottom: 16px;">
                <h2 style="margin: 0 0 8px; color: {{ $primaryColor }};">نجاح اختبار إرسال البريد الإلكتروني</h2>
                <p style="margin: 0; line-height: 1.7;">تم إرسال هذه الرسالة بنجاح من بوابة إدارة {{ $brand['name_ar'] ?? 'أكيورا ستور' }} ({{ $senderName }}) عبر مزود الإرسال المعتمد ({{ $driver }}).</p>
            </div>
            <div dir="ltr" style="text-align: left;">
                <h2 style="margin: 0 0 8px; color: {{ $primaryColor }};">{{ $brand['name_en'] ?? 'Accura Store' }} Email Delivery Test Successful</h2>
                <p style="margin: 0; line-height: 1.6;">Sent successfully from {{ $senderName }} using the configured mail provider ({{ $driver }}) at {{ $testedAtIso }}.</p>
            </div>
        </div>
        @include('emails.partials.brand-footer', ['brand' => $brand])
    </div>
</body>
</html>
