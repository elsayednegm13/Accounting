<!DOCTYPE html>
<html lang="ar">
<head>
    <meta charset="UTF-8">
    <title>{{ $invoiceNumber }}</title>
</head>
<body style="font-family: 'Segoe UI', Tahoma, Arial, sans-serif; background-color: #f8fafc; margin: 0; padding: 24px; color: #0f172a;">
    <div style="max-width: 660px; margin: 0 auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 14px; overflow: hidden;">
        <div style="background: {{ $isOverdue ? '#b91c1c' : '#0f766e' }}; color: #ffffff; padding: 22px 26px;">
            <h1 style="margin: 0; font-size: 18px;">
                {{ $isOverdue ? 'تذكير بسداد فاتورة متأخرة' : 'تذكير بموعد سداد فاتورة الاشتراك' }} — {{ $invoiceNumber }}
            </h1>
        </div>

        <div dir="rtl" style="padding: 24px 26px; border-bottom: 1px solid #e2e8f0; text-align: right;">
            <p style="margin: 0 0 12px; line-height: 1.7;">عزيزنا عميل <strong>{{ $tenantName }}</strong>،</p>
            <p style="margin: 0 0 16px; line-height: 1.7;">
                @if($isOverdue)
                    نود تذكيركم بأن الفاتورة رقم <strong>{{ $invoiceNumber }}</strong> بمبلغ <strong>{{ number_format((float) $total, 2) }} {{ $currency }}</strong> قد تجاوزت تاريخ الاستحقاق (<strong>{{ $dueDate }}</strong>). يرجى إتمام السداد لضمان استمرار عمل منشأتكم دون انقطاع.
                @else
                    نود تذكيركم بقرب موعد استحقاق الفاتورة رقم <strong>{{ $invoiceNumber }}</strong> بمبلغ <strong>{{ number_format((float) $total, 2) }} {{ $currency }}</strong> وذلك بتاريخ <strong>{{ $dueDate }}</strong>.
                @endif
            </p>
            <div style="margin: 22px 0 16px; text-align: center;">
                <a href="{{ $paymentUrl }}" style="display: inline-block; background: #0f766e; color: #ffffff; text-decoration: none; font-weight: 700; padding: 12px 28px; border-radius: 10px; font-size: 14px;">
                    ادفع الفاتورة الآن
                </a>
            </div>
            <p style="margin: 0; font-size: 12px; color: #64748b; word-break: break-all;">
                رابط السداد المباشر: <a href="{{ $paymentUrl }}" style="color: #0f766e;">{{ $paymentUrl }}</a>
            </p>
        </div>

        <div dir="ltr" style="padding: 24px 26px; text-align: left;">
            <p style="margin: 0 0 12px; line-height: 1.6;">Dear <strong>{{ $tenantName }}</strong> team,</p>
            <p style="margin: 0 0 16px; line-height: 1.6;">
                @if($isOverdue)
                    This is a friendly reminder that invoice <strong>{{ $invoiceNumber }}</strong> for <strong>{{ number_format((float) $total, 2) }} {{ $currency }}</strong> is past due (Due: <strong>{{ $dueDate }}</strong>). Please complete payment to keep your workspace active.
                @else
                    This is a reminder that invoice <strong>{{ $invoiceNumber }}</strong> for <strong>{{ number_format((float) $total, 2) }} {{ $currency }}</strong> is due on <strong>{{ $dueDate }}</strong>.
                @endif
            </p>
            <div style="margin: 16px 0;">
                <a href="{{ $paymentUrl }}" style="display: inline-block; background: #0f766e; color: #ffffff; text-decoration: none; font-weight: 700; padding: 11px 24px; border-radius: 10px; font-size: 14px;">
                    Pay Invoice Now
                </a>
            </div>
        </div>
    </div>
</body>
</html>
