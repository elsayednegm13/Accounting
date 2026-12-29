<!DOCTYPE html>
<html lang="ar">
<head>
    <meta charset="UTF-8">
    <title>مرحباً بك | Welcome</title>
</head>
<body style="font-family: 'Segoe UI', Tahoma, Arial, sans-serif; background-color: #f8fafc; margin: 0; padding: 24px; color: #0f172a;">
    <div style="max-width: 620px; margin: 0 auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 10px; overflow: hidden;">
        <div style="background: #0f766e; color: #ffffff; padding: 20px 24px;">
            <h1 style="margin: 0; font-size: 18px;">{{ $tenantName }} ({{ $tenantSlug }})</h1>
        </div>

        <div dir="rtl" style="padding: 24px; border-bottom: 1px solid #e2e8f0; text-align: right;">
            <h2 style="margin: 0 0 12px; font-size: 16px;">تم تجهيز مساحة شركتك بنجاح</h2>
            <p style="margin: 0 0 12px; line-height: 1.7;">مرحباً {{ $adminName }}،</p>
            <p style="margin: 0 0 12px; line-height: 1.7;">
                تم تأسيس مساحة العمل الخاصة بشركة <strong>{{ $tenantName }}</strong> على باقة <strong>{{ $planNameAr }}</strong>.
            </p>
            <p style="margin: 0 0 16px; line-height: 1.7;">
                بريد الدخول: <strong>{{ $adminEmail }}</strong>
            </p>
            <p style="margin: 0 0 12px;">
                <a href="{{ $portalUrl }}" style="display: inline-block; background: #0f766e; color: #ffffff; text-decoration: none; padding: 10px 20px; border-radius: 6px; font-weight: 600;">
                    فتح بوابة الشركة
                </a>
            </p>
        </div>

        <div dir="ltr" style="padding: 24px; text-align: left;">
            <h2 style="margin: 0 0 12px; font-size: 16px;">Your Company Workspace is Ready</h2>
            <p style="margin: 0 0 12px; line-height: 1.6;">Hello {{ $adminName }},</p>
            <p style="margin: 0 0 12px; line-height: 1.6;">
                Your workspace for <strong>{{ $tenantName }}</strong> has been provisioned on the <strong>{{ $planNameEn }}</strong> plan.
            </p>
            <p style="margin: 0 0 16px; line-height: 1.6;">
                Login Email: <strong>{{ $adminEmail }}</strong>
            </p>
            <p style="margin: 0;">
                <a href="{{ $portalUrl }}" style="display: inline-block; background: #0f766e; color: #ffffff; text-decoration: none; padding: 10px 20px; border-radius: 6px; font-weight: 600;">
                    Open Company Portal
                </a>
            </p>
        </div>
        @include('emails.partials.brand-footer')
    </div>
</body>
</html>
