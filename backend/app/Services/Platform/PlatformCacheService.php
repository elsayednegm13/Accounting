<?php

namespace App\Services\Platform;

use App\Models\Plan;
use App\Models\PlatformSetting;
use Illuminate\Support\Facades\Cache;

class PlatformCacheService
{
    public const PUBLIC_SITE_CACHE_KEY = 'platform:public_site';

    public const DEFAULT_TTL_SECONDS = 600;

    /**
     * Return cached public marketing site payload (branding + bilingual CMS + public active plans).
     *
     * @return array<string, mixed>
     */
    public function getPublicSitePayload(): array
    {
        /** @var array<string, mixed> $payload */
        $payload = Cache::remember(
            self::PUBLIC_SITE_CACHE_KEY,
            self::DEFAULT_TTL_SECONDS,
            fn (): array => $this->buildPublicSitePayload()
        );

        return $payload;
    }

    public function forgetPublicSite(): void
    {
        Cache::forget(self::PUBLIC_SITE_CACHE_KEY);
    }

    /**
     * @return array<string, mixed>
     */
    public function buildPublicSitePayload(): array
    {
        $settings = PlatformSetting::query()->get()->keyBy('key');

        $extract = static function (string $key, array $defaultAr, array $defaultEn, array $defaultMeta = []) use ($settings): array {
            /** @var PlatformSetting|null $row */
            $row = $settings->get($key);

            return [
                'ar' => $row?->value_ar ?: $defaultAr,
                'en' => $row?->value_en ?: $defaultEn,
                'meta' => $row?->meta ?: $defaultMeta,
            ];
        };

        $branding = $extract(
            'branding',
            ['platform_name' => 'Accounting', 'tagline' => 'النظام المحاسبي السحابي ونقاط البيع الذكية'],
            ['platform_name' => 'Accounting', 'tagline' => 'Cloud Accounting & Offline-First Dual POS'],
            ['primary_color' => '#0F766E', 'accent_color' => '#0284C7', 'logo_url' => null, 'radius' => '0.5rem']
        );

        $plans = Plan::query()
            ->where('is_public', true)
            ->where('is_active', true)
            ->orderBy('sort_order')
            ->orderBy('price_monthly')
            ->get()
            ->map(static fn (Plan $plan): array => [
                'id' => $plan->id,
                'code' => $plan->code,
                'name_ar' => $plan->name_ar,
                'name_en' => $plan->name_en,
                'description_ar' => $plan->description_ar,
                'description_en' => $plan->description_en,
                'price_monthly' => (string) $plan->price_monthly,
                'price_yearly' => (string) $plan->price_yearly,
                'currency' => $plan->currency,
                'trial_days' => $plan->trial_days,
                'sort_order' => $plan->sort_order,
                'quotas' => $plan->quotas ?? [],
                'features' => $plan->features ?? [],
            ])
            ->values()
            ->all();

        $contactForm = $extract(
            'contact_form_config',
            ['auto_reply' => 'شكراً لتواصلك معنا! تم استلام طلبك بنجاح وسيتواصل معك فريقنا قريباً.'],
            ['auto_reply' => 'Thank you for contacting us! We have received your inquiry and will reply shortly.'],
            [
                'show_company_field' => true,
                'show_phone_field' => true,
                'show_branches_field' => true,
                'show_employees_field' => true,
                'show_plan_selector' => true,
                'notification_email' => 'sales@accounting.local',
            ]
        );

        return [
            'branding' => $branding,
            'cms' => [
                'hero' => $extract('cms_hero', [], []),
                'features' => $extract('cms_features', [], []),
                'modules' => $extract('cms_modules', [], []),
                'faq' => $extract('cms_faq', [], []),
                'footer' => $extract('cms_footer', [], []),
                'seo' => $extract('cms_seo', [], []),
            ],
            'contact_form' => $contactForm,
            'plans' => $plans,
        ];
    }
}
