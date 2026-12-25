<!DOCTYPE html>
<html lang="ar">
<head>
    <meta charset="UTF-8">
    <title>{{ $subjectAr }} | {{ $subjectEn }}</title>
</head>
<body style="font-family: 'Segoe UI', Tahoma, Arial, sans-serif; background-color: #f8fafc; margin: 0; padding: 24px; color: #0f172a;">
    <div style="max-width: 620px; margin: 0 auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 10px; overflow: hidden;">
        <div style="background: #0f766e; color: #ffffff; padding: 18px 24px;">
            <h1 style="margin: 0; font-size: 17px;">{{ $subjectAr }}</h1>
            <p style="margin: 4px 0 0; font-size: 13px; opacity: 0.9;">{{ $subjectEn }}</p>
        </div>

        <div dir="rtl" style="padding: 24px; border-bottom: 1px solid #e2e8f0; text-align: right;">
            <p style="margin: 0 0 12px;">مرحباً {{ $recipientName }} ({{ $tenantName }})،</p>
            <div style="line-height: 1.75; white-space: pre-line;">{{ $bodyAr }}</div>
        </div>

        <div dir="ltr" style="padding: 24px; text-align: left;">
            <p style="margin: 0 0 12px;">Hello {{ $recipientName }} ({{ $tenantName }}),</p>
            <div style="line-height: 1.65; white-space: pre-line;">{{ $bodyEn }}</div>
        </div>
    </div>
</body>
</html>
