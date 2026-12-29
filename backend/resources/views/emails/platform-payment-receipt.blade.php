@php
    $brand = $brand ?? app(\App\Services\Platform\PlatformCacheService::class)->getPublicBrandingPayload();
@endphp
<!DOCTYPE html>
<html lang="ar">
<head>
    <meta charset="UTF-8">
    <title>{{ $invoiceNumber }} — {{ $brand['name_en'] ?? 'Accura Store' }}</title>
</head>
<body style="font-family: 'Segoe UI', Tahoma, Arial, sans-serif; background-color: #f8fafc; margin: 0; padding: 24px; color: #0f172a;">
    <div style="max-width: 660px; margin: 0 auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 14px; overflow: hidden;">
        <div style="background: #047857; color: #ffffff; padding: 22px 26px;">
            @include('emails.partials.brand-header', ['brand' => $brand])
            <h1 style="margin: 0; font-size: 18px;">تم استلام السداد وتفعيل اشتراككم بنجاح — {{ $invoiceNumber }}</h1>
        </div>

        <div dir="rtl" style="padding: 24px 26px; border-bottom: 1px solid #e2e8f0; text-align: right;">
            <p style="margin: 0 0 12px; line-height: 1.7;">عزيزنا عميل <strong>{{ $tenantName }}</strong>،</p>
            <p style="margin: 0 0 16px; line-height: 1.7;">
                نؤكد لكم استلام سداد الفاتورة رقم <strong>{{ $invoiceNumber }}</strong> بمبلغ <strong>{{ number_format((float) $total, 2) }} {{ $currency }}</strong> بتاريخ <strong>{{ $paidAt }}</strong>، وقد تم تفعيل اشتراك منشأتكم تلقائياً.
            </p>
            <table style="width: 100%; border-collapse: collapse; font-size: 14px;">
                @if(!empty($planNameAr))
                    <tr>
                        <td style="padding: 8px; border-bottom: 1px solid #e2e8f0;">الباقة النشطة</td>
                        <td style="padding: 8px; border-bottom: 1px solid #e2e8f0; text-align: left; font-weight: 700;">{{ $planNameAr }}</td>
                    </tr>
                @endif
                @if(!empty($subscriptionEndsAt))
                    <tr>
                        <td style="padding: 8px; border-bottom: 1px solid #e2e8f0;">ساري حتى تاريخ</td>
                        <td style="padding: 8px; border-bottom: 1px solid #e2e8f0; text-align: left; font-weight: 700;">{{ $subscriptionEndsAt }}</td>
                    </tr>
                @endif
                @if(!empty($paymentReference))
                    <tr>
                        <td style="padding: 8px; border-bottom: 1px solid #e2e8f0;">المرجع المالي</td>
                        <td style="padding: 8px; border-bottom: 1px solid #e2e8f0; text-align: left;">{{ $paymentReference }}</td>
                    </tr>
                @endif
            </table>
        </div>

        <div dir="ltr" style="padding: 24px 26px; text-align: left;">
            <p style="margin: 0 0 12px; line-height: 1.6;">Dear <strong>{{ $tenantName }}</strong> team,</p>
            <p style="margin: 0 0 12px; line-height: 1.6;">
                Thank you! We have confirmed your payment of <strong>{{ number_format((float) $total, 2) }} {{ $currency }}</strong> for invoice <strong>{{ $invoiceNumber }}</strong> on <strong>{{ $paidAt }}</strong>.
            </p>
            @if(!empty($planNameEn))
                <p style="margin: 0 0 6px; font-size: 14px;"><strong>Active Plan:</strong> {{ $planNameEn }}</p>
            @endif
            @if(!empty($subscriptionEndsAt))
                <p style="margin: 0; font-size: 14px;"><strong>Valid Until:</strong> {{ $subscriptionEndsAt }}</p>
            @endif
        </div>
        @include('emails.partials.brand-footer', ['brand' => $brand])
    </div>
</body>
</html>
