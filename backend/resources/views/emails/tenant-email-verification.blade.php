<!DOCTYPE html>
<html lang="ar">
<head>
    <meta charset="UTF-8">
    <title>تفعيل البريد الإلكتروني | Email Verification</title>
</head>
<body style="font-family: 'Segoe UI', Tahoma, Arial, sans-serif; background-color: #f8fafc; margin: 0; padding: 24px; color: #0f172a;">
    <div style="max-width: 600px; margin: 0 auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 10px; overflow: hidden;">
        <div style="background: #0f172a; color: #ffffff; padding: 20px 24px;">
            <h1 style="margin: 0; font-size: 18px;">{{ $tenantName }} ({{ $tenantSlug }})</h1>
        </div>

        <div dir="rtl" style="padding: 24px; border-bottom: 1px solid #e2e8f0; text-align: right;">
            <h2 style="margin: 0 0 12px; font-size: 16px;">تفعيل البريد الإلكتروني</h2>
            <p style="margin: 0 0 12px; line-height: 1.7;">مرحباً {{ $userName }}،</p>
            <p style="margin: 0 0 16px; line-height: 1.7;">
                يرجى تفعيل بريدك الإلكتروني لحسابك في <strong>{{ $tenantName }}</strong> عبر الضغط على الزر أدناه
                (الرابط صالح لمدة {{ $expiresInMinutes }} دقيقة):
            </p>
            <p style="margin: 0 0 16px;">
                <a href="{{ $verificationUrl }}" style="display: inline-block; background: #16a34a; color: #ffffff; text-decoration: none; padding: 10px 20px; border-radius: 6px; font-weight: 600;">
                    تفعيل البريد الإلكتروني
                </a>
            </p>
            <p style="margin: 0; font-size: 13px; color: #475569;">
                إذا لم تقم بإنشاء هذا الحساب، يمكنك تجاهل هذه الرسالة.
            </p>
        </div>

        <div dir="ltr" style="padding: 24px; text-align: left;">
            <h2 style="margin: 0 0 12px; font-size: 16px;">Verify Your Email Address</h2>
            <p style="margin: 0 0 12px; line-height: 1.6;">Hello {{ $userName }},</p>
            <p style="margin: 0 0 16px; line-height: 1.6;">
                Please verify your email address for your account at <strong>{{ $tenantName }}</strong> by clicking the button below
                (valid for {{ $expiresInMinutes }} minutes):
            </p>
            <p style="margin: 0 0 16px;">
                <a href="{{ $verificationUrl }}" style="display: inline-block; background: #16a34a; color: #ffffff; text-decoration: none; padding: 10px 20px; border-radius: 6px; font-weight: 600;">
                    Verify Email Address
                </a>
            </p>
            <p style="margin: 0; font-size: 13px; color: #475569;">
                If you did not create an account, no further action is required.
            </p>
        </div>
        @include('emails.partials.brand-footer')
    </div>
</body>
</html>
