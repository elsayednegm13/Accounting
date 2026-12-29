<!DOCTYPE html>
<html lang="ar">
<head>
    <meta charset="UTF-8">
    <title>استعادة كلمة المرور | Password Reset</title>
</head>
<body style="font-family: 'Segoe UI', Tahoma, Arial, sans-serif; background-color: #f8fafc; margin: 0; padding: 24px; color: #0f172a;">
    <div style="max-width: 600px; margin: 0 auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 10px; overflow: hidden;">
        <div style="background: #0f172a; color: #ffffff; padding: 20px 24px;">
            <h1 style="margin: 0; font-size: 18px;">{{ $tenantName }} ({{ $tenantSlug }})</h1>
        </div>

        <div dir="rtl" style="padding: 24px; border-bottom: 1px solid #e2e8f0; text-align: right;">
            <h2 style="margin: 0 0 12px; font-size: 16px;">استعادة كلمة المرور</h2>
            <p style="margin: 0 0 12px; line-height: 1.7;">مرحباً {{ $userName }}،</p>
            <p style="margin: 0 0 16px; line-height: 1.7;">
                تلقّينا طلباً لإعادة تعيين كلمة المرور الخاصة بحسابك في <strong>{{ $tenantName }}</strong>.
                اضغط على الزر أدناه لإكمال إعادة التعيين (صالح لمدة {{ $expiresInMinutes }} دقيقة):
            </p>
            <p style="margin: 0 0 16px;">
                <a href="{{ $resetUrl }}" style="display: inline-block; background: #2563eb; color: #ffffff; text-decoration: none; padding: 10px 20px; border-radius: 6px; font-weight: 600;">
                    إعادة تعيين كلمة المرور
                </a>
            </p>
            <p style="margin: 0; font-size: 13px; color: #475569;">
                إذا لم تطلب إعادة تعيين كلمة المرور، يمكنك تجاهل هذه الرسالة بأمان.
            </p>
        </div>

        <div dir="ltr" style="padding: 24px; text-align: left;">
            <h2 style="margin: 0 0 12px; font-size: 16px;">Password Reset Request</h2>
            <p style="margin: 0 0 12px; line-height: 1.6;">Hello {{ $userName }},</p>
            <p style="margin: 0 0 16px; line-height: 1.6;">
                We received a request to reset the password for your account at <strong>{{ $tenantName }}</strong>.
                Click the button below to reset it (valid for {{ $expiresInMinutes }} minutes):
            </p>
            <p style="margin: 0 0 16px;">
                <a href="{{ $resetUrl }}" style="display: inline-block; background: #2563eb; color: #ffffff; text-decoration: none; padding: 10px 20px; border-radius: 6px; font-weight: 600;">
                    Reset Password
                </a>
            </p>
            <p style="margin: 0; font-size: 13px; color: #475569;">
                If you did not request a password reset, no further action is required.
            </p>
        </div>
        @include('emails.partials.brand-footer')
    </div>
</body>
</html>
