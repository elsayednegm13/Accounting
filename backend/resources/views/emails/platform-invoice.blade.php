<!DOCTYPE html>
<html lang="ar">
<head>
    <meta charset="UTF-8">
    <title>{{ $invoiceNumber }}</title>
</head>
<body style="font-family: 'Segoe UI', Tahoma, Arial, sans-serif; background-color: #f8fafc; margin: 0; padding: 24px; color: #0f172a;">
    <div style="max-width: 660px; margin: 0 auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden;">
        <div style="background: #0f766e; color: #ffffff; padding: 20px 24px;">
            <h1 style="margin: 0; font-size: 18px;">فاتورة اشتراك المنصة | Platform Invoice — {{ $invoiceNumber }}</h1>
        </div>

        <div dir="rtl" style="padding: 24px; border-bottom: 1px solid #e2e8f0; text-align: right;">
            <p style="margin: 0 0 12px; line-height: 1.7;">عزيزنا عميل <strong>{{ $tenantName }}</strong>،</p>
            <p style="margin: 0 0 16px; line-height: 1.7;">
                مرفق تفاصيل فاتورة الاشتراك رقم <strong>{{ $invoiceNumber }}</strong> بتاريخ إصدار <strong>{{ $issueDate }}</strong> وتاريخ استحقاق <strong>{{ $dueDate }}</strong>.
            </p>
            <table style="width: 100%; border-collapse: collapse; margin-bottom: 16px; font-size: 14px;">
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
            @if(!empty($notesAr))
                <p style="margin: 0; font-size: 13px; color: #475569;">{{ $notesAr }}</p>
            @endif
        </div>

        <div dir="ltr" style="padding: 24px; text-align: left;">
            <p style="margin: 0 0 12px; line-height: 1.6;">Dear <strong>{{ $tenantName }}</strong> team,</p>
            <p style="margin: 0 0 16px; line-height: 1.6;">
                Please find your subscription invoice <strong>{{ $invoiceNumber }}</strong> issued on <strong>{{ $issueDate }}</strong> (Due: <strong>{{ $dueDate }}</strong>).
            </p>
            <p style="margin: 0 0 8px; font-weight: 700; font-size: 15px;">
                Total Including Tax: {{ number_format((float) $total, 2) }} {{ $currency }}
            </p>
            @if(!empty($notesEn))
                <p style="margin: 0; font-size: 13px; color: #475569;">{{ $notesEn }}</p>
            @endif
        </div>
    </div>
</body>
</html>
