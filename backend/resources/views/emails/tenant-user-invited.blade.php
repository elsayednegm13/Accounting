<!DOCTYPE html>
<html lang="ar">
<head>
    <meta charset="UTF-8">
    <title>دعوة انضمام | Team Invitation</title>
</head>
<body style="font-family: 'Segoe UI', Tahoma, Arial, sans-serif; background-color: #f8fafc; margin: 0; padding: 24px; color: #0f172a;">
    <div style="max-width: 620px; margin: 0 auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 10px; overflow: hidden;">
        <div style="background: #0f766e; color: #ffffff; padding: 18px 24px;">
            <h1 style="margin: 0; font-size: 18px;">{{ $tenantName }} ({{ $tenantSlug }})</h1>
        </div>
        <div dir="rtl" style="padding: 24px; border-bottom: 1px solid #e2e8f0; text-align: right;">
            <p style="margin: 0 0 12px;">مرحباً {{ $userName }}،</p>
            <p style="margin: 0 0 16px; line-height: 1.7;">
                قام <strong>{{ $invitedByName }}</strong> بدعوتك للانضمام إلى فريق <strong>{{ $tenantName }}</strong>.
                يمكنك تسجيل الدخول باستخدام بريدك <strong>{{ $userEmail }}</strong> أو استخدام خيار استعادة كلمة المرور لتعيين كلمتك الخاصة.
            </p>
            <a href="{{ $portalUrl }}" style="display: inline-block; background: #0f766e; color: #ffffff; text-decoration: none; padding: 10px 20px; border-radius: 6px; font-weight: 600;">
                فتح بوابة الشركة
            </a>
        </div>
        <div dir="ltr" style="padding: 24px; text-align: left;">
            <p style="margin: 0 0 12px;">Hello {{ $userName }},</p>
            <p style="margin: 0 0 16px; line-height: 1.6;">
                <strong>{{ $invitedByName }}</strong> invited you to join <strong>{{ $tenantName }}</strong>.
                Sign in with <strong>{{ $userEmail }}</strong> or reset your password to get started.
            </p>
            <a href="{{ $portalUrl }}" style="display: inline-block; background: #0f766e; color: #ffffff; text-decoration: none; padding: 10px 20px; border-radius: 6px; font-weight: 600;">
                Open Company Portal
            </a>
        </div>
        @include('emails.partials.brand-footer')
    </div>
</body>
</html>
