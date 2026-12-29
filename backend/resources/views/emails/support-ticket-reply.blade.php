@php
    $brand = $brand ?? app(\App\Services\Platform\PlatformCacheService::class)->getPublicBrandingPayload();
    $primaryColor = $brand['primary_color'] ?? '#0F766E';
@endphp
<!DOCTYPE html>
<html lang="ar">
<head>
    <meta charset="UTF-8">
    <title>تحديث تذكرة الدعم | Support Ticket Update</title>
</head>
<body style="font-family: 'Segoe UI', Tahoma, Arial, sans-serif; background-color: #f8fafc; margin: 0; padding: 24px; color: #0f172a;">
    <div style="max-width: 620px; margin: 0 auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 10px; overflow: hidden;">
        <div style="background: #0f172a; color: #ffffff; padding: 18px 24px;">
            @include('emails.partials.brand-header', ['brand' => $brand])
            <h1 style="margin: 0; font-size: 17px;">{{ $ticketNumber }} — {{ $subjectLine }}</h1>
        </div>

        <div dir="rtl" style="padding: 24px; border-bottom: 1px solid #e2e8f0; text-align: right;">
            <p style="margin: 0 0 10px;">مرحباً {{ $requesterName }}،</p>
            <p style="margin: 0 0 12px;">أضاف <strong>{{ $responderName }}</strong> رداً جديداً على تذكرتك (الحالة الحالية: <strong>{{ $ticketStatus }}</strong>):</p>
            <div style="background: #f8fafc; border-right: 4px solid #0f766e; padding: 12px 16px; border-radius: 6px; white-space: pre-line;">{{ $replyBody }}</div>
        </div>

        <div dir="ltr" style="padding: 24px; text-align: left;">
            <p style="margin: 0 0 10px;">Hello {{ $requesterName }},</p>
            <p style="margin: 0 0 12px;"><strong>{{ $responderName }}</strong> posted a new reply to your ticket (Status: <strong>{{ $ticketStatus }}</strong>):</p>
            <div style="background: #f8fafc; border-left: 4px solid {{ $primaryColor }}; padding: 12px 16px; border-radius: 6px; white-space: pre-line;">{{ $replyBody }}</div>
        </div>
        @include('emails.partials.brand-footer', ['brand' => $brand])
    </div>
</body>
</html>
