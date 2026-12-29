@php
    $brand = $brand ?? app(\App\Services\Platform\PlatformCacheService::class)->getPublicBrandingPayload();
    $primaryColor = $brand['primary_color'] ?? '#0F766E';
@endphp
<!DOCTYPE html>
<html lang="ar">
<head>
    <meta charset="UTF-8">
    <title>{{ $requestNumber }} — {{ $brand['name_en'] ?? 'Accura Store' }}</title>
</head>
<body style="font-family: 'Segoe UI', Tahoma, Arial, sans-serif; background-color: #f8fafc; margin: 0; padding: 24px; color: #0f172a;">
    <div style="max-width: 660px; margin: 0 auto; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 14px; overflow: hidden;">
        <div style="background: {{ $status === 'rejected' ? '#991b1b' : $primaryColor }}; color: #ffffff; padding: 22px 26px;">
            @include('emails.partials.brand-header', ['brand' => $brand])
            <h1 style="margin: 0; font-size: 18px;">
                {{ $status === 'rejected' ? 'تحديث حول طلب تغيير الباقة' : 'تم اعتماد طلب تغيير الباقة' }} — {{ $requestNumber }}
            </h1>
        </div>

        <div dir="rtl" style="padding: 24px 26px; border-bottom: 1px solid #e2e8f0; text-align: right;">
            <p style="margin: 0 0 12px; line-height: 1.7;">عزيزنا عميل <strong>{{ $tenantName }}</strong>،</p>
            @if($status === 'rejected')
                <p style="margin: 0 0 12px; line-height: 1.7;">
                    نعتذر عن عدم إمكانية اعتماد طلب تغيير الباقة رقم <strong>{{ $requestNumber }}</strong> إلى باقة <strong>{{ $planNameAr }}</strong> في الوقت الحالي.
                </p>
                @if(!empty($reason))
                    <div style="background: #fef2f2; border: 1px solid #fecaca; border-radius: 10px; padding: 12px 14px; font-size: 13px; color: #991b1b;">
                        <strong>السبب:</strong> {{ $reason }}
                    </div>
                @endif
            @else
                <p style="margin: 0 0 16px; line-height: 1.7;">
                    تمت الموافقة على طلب تغيير باقة منشأتكم رقم <strong>{{ $requestNumber }}</strong> إلى باقة <strong>{{ $planNameAr }}</strong>.
                </p>
                @if(!empty($paymentUrl))
                    <div style="margin: 18px 0; text-align: center;">
                        <a href="{{ $paymentUrl }}" style="display: inline-block; background: #0f766e; color: #ffffff; text-decoration: none; font-weight: 700; padding: 12px 26px; border-radius: 10px; font-size: 14px;">
                            إتمام السداد وتفعيل الباقة
                        </a>
                    </div>
                @endif
            @endif
        </div>

        <div dir="ltr" style="padding: 24px 26px; text-align: left;">
            <p style="margin: 0 0 12px; line-height: 1.6;">Dear <strong>{{ $tenantName }}</strong> team,</p>
            @if($status === 'rejected')
                <p style="margin: 0 0 10px; line-height: 1.6;">
                    Your plan change request <strong>{{ $requestNumber }}</strong> to <strong>{{ $planNameEn }}</strong> could not be approved at this time.
                </p>
                @if(!empty($reason))
                    <p style="margin: 0; font-size: 13px; color: #991b1b;"><strong>Reason:</strong> {{ $reason }}</p>
                @endif
            @else
                <p style="margin: 0 0 14px; line-height: 1.6;">
                    Your plan change request <strong>{{ $requestNumber }}</strong> to <strong>{{ $planNameEn }}</strong> has been approved.
                </p>
                @if(!empty($paymentUrl))
                    <a href="{{ $paymentUrl }}" style="display: inline-block; background: {{ $primaryColor }}; color: #ffffff; text-decoration: none; font-weight: 700; padding: 11px 22px; border-radius: 10px; font-size: 14px;">
                        Complete Payment &amp; Activate
                    </a>
                @endif
            @endif
        </div>
        @include('emails.partials.brand-footer', ['brand' => $brand])
    </div>
</body>
</html>
