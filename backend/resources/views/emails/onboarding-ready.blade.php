@php
    $brand = $brand ?? app(\App\Services\Platform\PlatformCacheService::class)->getPublicBrandingPayload();
    $primaryColor = $brand['primary_color'] ?? '#0F766E';
@endphp
<!DOCTYPE html>
<html lang="ar">
<head>
    <meta charset="UTF-8">
    <title>{{ $brand['name_ar'] ?? 'أكيورا ستور' }} | {{ $brand['name_en'] ?? 'Accura Store' }}</title>
</head>
<body style="font-family: 'Segoe UI', Tahoma, Arial, sans-serif; background-color: #f8fafc; margin: 0; padding: 24px; color: #0f172a;">
    <div style="max-width: 620px; margin: 0 auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden;">
        <div style="background: {{ $primaryColor }}; color: #ffffff; padding: 20px 24px;">
            @include('emails.partials.brand-header', ['brand' => $brand])
            <h1 style="margin: 0; font-size: 18px;">تم اعتماد الدفع بنجاح | Payment Confirmed</h1>
        </div>
        <div dir="rtl" style="padding: 24px; border-bottom: 1px solid #e2e8f0; text-align: right;">
            <p style="margin: 0 0 12px; line-height: 1.7;">مرحباً {{ $payerName }}،</p>
            <p style="margin: 0 0 12px; line-height: 1.7;">
                تم اعتماد دفعتك بمبلغ <strong>{{ number_format((float) $total, 2) }} {{ $currency }}</strong> للاشتراك في <strong>{{ $planNameAr }}</strong>.
            </p>
            <p style="margin: 0 0 18px; line-height: 1.7;">
                يمكنك الآن إكمال بيانات شركتك واختيار النطاق الفرعي الخاص بك للدخول الفوري:
            </p>
            <p style="margin: 0 0 12px;">
                <a href="{{ $onboardingUrl }}" style="display: inline-block; background: #0f766e; color: #ffffff; text-decoration: none; padding: 12px 22px; border-radius: 8px; font-weight: 600;">
                    إكمال تأسيس الشركة الآن
                </a>
            </p>
        </div>
        <div dir="ltr" style="padding: 24px; text-align: left;">
            <p style="margin: 0 0 12px; line-height: 1.6;">Hello {{ $payerName }},</p>
            <p style="margin: 0 0 12px; line-height: 1.6;">
                Your payment of <strong>{{ number_format((float) $total, 2) }} {{ $currency }}</strong> for <strong>{{ $planNameEn }}</strong> has been approved.
            </p>
            <p style="margin: 0;">
                <a href="{{ $onboardingUrl }}" style="display: inline-block; background: {{ $primaryColor }}; color: #ffffff; text-decoration: none; padding: 12px 22px; border-radius: 8px; font-weight: 600;">
                    Complete Company Setup
                </a>
            </p>
        </div>
        @include('emails.partials.brand-footer', ['brand' => $brand])
    </div>
</body>
</html>
