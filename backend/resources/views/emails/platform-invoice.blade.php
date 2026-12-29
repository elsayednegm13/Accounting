@php
    $brand = $brand ?? app(\App\Services\Platform\PlatformCacheService::class)->getPublicBrandingPayload();
    $primaryColor = $brand['primary_color'] ?? '#0F766E';
@endphp
<!DOCTYPE html>
<html lang="ar">
<head>
    <meta charset="UTF-8">
    <title>{{ $invoiceNumber }} — {{ $brand['name_en'] ?? 'Accura Store' }}</title>
</head>
<body style="font-family: 'Segoe UI', Tahoma, Arial, sans-serif; background-color: #f8fafc; margin: 0; padding: 24px; color: #0f172a;">
    <div style="max-width: 660px; margin: 0 auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 14px; overflow: hidden;">
        <div style="background: {{ $primaryColor }}; color: #ffffff; padding: 22px 26px;">
            @include('emails.partials.brand-header', ['brand' => $brand])
            <h1 style="margin: 0; font-size: 18px;">فاتورة اشتراك {{ $brand['name_ar'] ?? 'أكيورا ستور' }} | {{ $brand['name_en'] ?? 'Accura Store' }} Invoice — {{ $invoiceNumber }}</h1>
        </div>

        <div dir="rtl" style="padding: 24px 26px; border-bottom: 1px solid #e2e8f0; text-align: right;">
            <p style="margin: 0 0 12px; line-height: 1.7;">عزيزنا عميل <strong>{{ $tenantName }}</strong>،</p>
            <p style="margin: 0 0 16px; line-height: 1.7;">
                تم إصدار فاتورة الاشتراك رقم <strong>{{ $invoiceNumber }}</strong> بتاريخ إصدار <strong>{{ $issueDate }}</strong> وتاريخ استحقاق <strong>{{ $dueDate }}</strong>.
            </p>
            <table style="width: 100%; border-collapse: collapse; margin-bottom: 18px; font-size: 14px;">
                <tr>
                    <td style="padding: 8px; border-bottom: 1px solid #e2e8f0;">المبلغ قبل الضريبة</td>
                    <td style="padding: 8px; border-bottom: 1px solid #e2e8f0; text-align: left; font-variant-numeric: tabular-nums;">{{ number_format((float) $subtotal, 2) }} {{ $currency }}</td>
                </tr>
                <tr>
                    <td style="padding: 8px; border-bottom: 1px solid #e2e8f0;">ضريبة القيمة المضافة ({{ number_format((float) $taxRate, 0) }}%)</td>
                    <td style="padding: 8px; border-bottom: 1px solid #e2e8f0; text-align: left; font-variant-numeric: tabular-nums;">{{ number_format((float) $taxAmount, 2) }} {{ $currency }}</td>
                </tr>
                <tr style="background: #f8fafc; font-weight: 700;">
                    <td style="padding: 10px 8px;">الإجمالي المستحق شامل الضريبة</td>
                    <td style="padding: 10px 8px; text-align: left; font-variant-numeric: tabular-nums;">{{ number_format((float) $total, 2) }} {{ $currency }}</td>
                </tr>
            </table>
            @if(!empty($paymentUrl) && $status !== 'paid')
                <div style="margin: 20px 0 16px; text-align: center;">
                    <a href="{{ $paymentUrl }}" style="display: inline-block; background: #0f766e; color: #ffffff; text-decoration: none; font-weight: 700; padding: 12px 26px; border-radius: 10px; font-size: 14px;">
                        ادفع الفاتورة الآن
                    </a>
                </div>
                <p style="margin: 0 0 12px; font-size: 12px; color: #64748b; word-break: break-all;">
                    أو انسخ رابط السداد المباشر: <a href="{{ $paymentUrl }}" style="color: #0f766e;">{{ $paymentUrl }}</a>
                </p>
            @endif
            @if(!empty($notesAr))
                <p style="margin: 0; font-size: 13px; color: #475569;">{{ $notesAr }}</p>
            @endif
        </div>

        <div dir="ltr" style="padding: 24px 26px; text-align: left;">
            <p style="margin: 0 0 12px; line-height: 1.6;">Dear <strong>{{ $tenantName }}</strong> team,</p>
            <p style="margin: 0 0 16px; line-height: 1.6;">
                Your subscription invoice <strong>{{ $invoiceNumber }}</strong> has been issued on <strong>{{ $issueDate }}</strong> (Due date: <strong>{{ $dueDate }}</strong>).
            </p>
            <p style="margin: 0 0 14px; font-weight: 700; font-size: 15px;">
                Total Including Tax: {{ number_format((float) $total, 2) }} {{ $currency }}
            </p>
            @if(!empty($paymentUrl) && $status !== 'paid')
                <div style="margin: 16px 0;">
                    <a href="{{ $paymentUrl }}" style="display: inline-block; background: #0f766e; color: #ffffff; text-decoration: none; font-weight: 700; padding: 11px 22px; border-radius: 10px; font-size: 14px;">
                        Pay Invoice Now
                    </a>
                </div>
            @endif
            @if(!empty($notesEn))
                <p style="margin: 0; font-size: 13px; color: #475569;">{{ $notesEn }}</p>
            @endif
        </div>
        @include('emails.partials.brand-footer', ['brand' => $brand])
    </div>
</body>
</html>
