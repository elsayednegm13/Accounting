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
     * Canonical bilingual Saudi commercial marketing defaults (100% pure business language).
     *
     * @return array<string, array{group: string, ar: array<string, mixed>, en: array<string, mixed>, meta: array<string, mixed>}>
     */
    public static function defaultPlatformSettings(): array
    {
        return [
            'branding' => [
                'group' => 'branding',
                'ar' => [
                    'platform_name' => 'Accounting',
                    'tagline' => 'منظومة سحابية متكاملة لإدارة المبيعات والمخزون ونقاط البيع والمحاسبة والفوترة الإلكترونية للأنشطة التجارية في المملكة والخليج',
                ],
                'en' => [
                    'platform_name' => 'Accounting',
                    'tagline' => 'Unified Cloud Platform for Retail Sales, Multi-Branch Inventory, Point of Sale, Accounting, and E-Invoicing in Saudi Arabia & GCC',
                ],
                'meta' => [
                    'primary_color' => '#0F766E',
                    'accent_color' => '#0284C7',
                    'logo_url' => null,
                    'logo_light_url' => null,
                    'logo_dark_url' => null,
                    'favicon_url' => null,
                    'radius' => '0.75rem',
                    'vat_number' => '310000000000003',
                    'cr_number' => '',
                ],
            ],
            'cms_hero' => [
                'group' => 'cms_hero',
                'ar' => [
                    'badge' => 'متوافق مع متطلبات الفوترة الإلكترونية في المملكة والخليج',
                    'title' => 'منظومة واحدة تدير مبيعاتك ومخزونك ومحاسبتك بدقة لحظية',
                    'subtitle' => 'أدر فروعك ونقاط البيع، تابع المخزون وتواريخ الصلاحية، وأصدر فواتيرك الضريبية المعتمدة مع قيود محاسبية تلقائية في الخلفية دون تعقيد.',
                    'primary_cta' => 'ابدأ اشتراكك الآن',
                    'secondary_cta' => 'اطلب عرض سعر',
                    'highlights' => [
                        'تشغيل فوري لمنشأتك خلال دقائق',
                        'فروع ومخازن مترابطة بمتوسط تكلفة دقيق',
                        'بيع متواصل دون انقطاع حتى عند ضعف الشبكة',
                    ],
                ],
                'en' => [
                    'badge' => 'Compliant with Saudi & GCC E-Invoicing Standards',
                    'title' => 'One Unified Platform for Sales, Inventory, Point of Sale, and Accounting',
                    'subtitle' => 'Run your branches and checkout counters, monitor stock and expiry alerts, and issue compliant tax invoices with automated accounting running behind the scenes.',
                    'primary_cta' => 'Start Your Subscription',
                    'secondary_cta' => 'Request a Custom Quote',
                    'highlights' => [
                        'Launch your workspace in minutes',
                        'Connected branches with live stock costing',
                        'Uninterrupted checkout even without internet',
                    ],
                ],
                'meta' => [],
            ],
            'cms_features' => [
                'group' => 'cms_features',
                'ar' => [
                    'title' => 'مزايا تجارية صُممت لتسريع نمو منشأتك وضبط أرباحك',
                    'items' => [
                        [
                            'title' => 'محاسبة تلقائية تعمل في الخلفية',
                            'description' => 'كل عملية بيع أو شراء أو جرد تتحول فوراً إلى قيود مالية متوازنة وميزانيات جاهزة للمراجعة دون أي إدخال مكرر.',
                        ],
                        [
                            'title' => 'امتثال ضريبي وفوترة إلكترونية معتمدة',
                            'description' => 'إصدار فواتير المنشآت والفواتير المبسطة برمز الاستجابة الضريبي والإقرار الضريبي الجاهز بضغطة زر لجميع نسب الضريبة الخليجية.',
                        ],
                        [
                            'title' => 'مخزون متعدد الفروع ورادار الصلاحية',
                            'description' => 'تتبّع الكميات والتكاليف والتحويلات بين الفروع مع تنبيهات مبكرة للمنتجات قريبة الانتهاء والبيع بالأقرب انتهاءً تلقائياً.',
                        ],
                        [
                            'title' => 'رؤية مالية واضحة للسيولة والأرباح',
                            'description' => 'راقب التدفقات النقدية، ربحية الفروع ومراكز التكلفة، وحسابات الشركاء من لوحة تحكم هادئة وسريعة الفهم.',
                        ],
                    ],
                ],
                'en' => [
                    'title' => 'Commercial Capabilities Built to Accelerate Growth and Protect Margins',
                    'items' => [
                        [
                            'title' => 'Automated Accounting in the Background',
                            'description' => 'Every sale, purchase, and inventory count generates balanced financial records automatically with zero manual double entry.',
                        ],
                        [
                            'title' => 'Certified E-Invoicing & GCC Tax Compliance',
                            'description' => 'Issue standard and simplified tax invoices with compliant QR codes and ready-to-file VAT returns across GCC tax rates.',
                        ],
                        [
                            'title' => 'Multi-Branch Inventory & Expiry Radar',
                            'description' => 'Track stock levels, weighted average costing, branch transfers, and proactive expiry alerts with earliest-expiry dispatch.',
                        ],
                        [
                            'title' => 'Clear Visibility Into Cash & Profitability',
                            'description' => 'Monitor live cash flow, branch and cost-center profitability, and partner accounts from one calm executive dashboard.',
                        ],
                    ],
                ],
                'meta' => [],
            ],
            'cms_modules' => [
                'group' => 'cms_modules',
                'ar' => [
                    'title' => 'وحدات مترابطة تنمو مع توسّع نشاطك التجاري',
                    'items' => [
                        [
                            'key' => 'accounting_core',
                            'title' => 'المحاسبة والفوترة الإلكترونية',
                            'description' => 'دليل حسابات جاهز حسب نشاطك، عروض أسعار وفواتير ضريبية، مصروفات، سندات قبض وصرف، وقوائم مالية فورية.',
                        ],
                        [
                            'key' => 'pos_retail',
                            'title' => 'نقاط البيع لمتاجر التجزئة',
                            'description' => 'شاشة بيع سريعة بقارئ الباركود، دفع مقسم بين النقد والبطاقات، إدارة ورديات الكاشير، وجرد الصندوق بدقة.',
                        ],
                        [
                            'key' => 'pos_fnb',
                            'title' => 'إدارة المطاعم والكافيهات وشاشة المطبخ',
                            'description' => 'تنظيم الصالات والطاولات، إضافات الوجبات، الطلبات المحلية والسفرية والتوصيل، وشاشة مطبخ فورية لتسريع التحضير.',
                        ],
                        [
                            'key' => 'inventory',
                            'title' => 'المخزون والمشتريات متعددة الفروع',
                            'description' => 'أوامر الشراء وفواتير الموردين، تحويلات الفروع، الجرد بالباركود، طباعة الملصقات، ومتابعة التشغيلات وتواريخ الانتهاء.',
                        ],
                    ],
                ],
                'en' => [
                    'title' => 'Connected Modules That Scale with Your Business',
                    'items' => [
                        [
                            'key' => 'accounting_core',
                            'title' => 'Smart Accounting & E-Invoicing',
                            'description' => 'Sector-ready chart of accounts, quotes and tax invoices, expenses, receipts, and real-time financial statements.',
                        ],
                        [
                            'key' => 'pos_retail',
                            'title' => 'Retail Point of Sale',
                            'description' => 'High-speed barcode checkout, split cash and card payments, cashier shift tracking, and accurate drawer reconciliation.',
                        ],
                        [
                            'key' => 'pos_fnb',
                            'title' => 'Restaurants, Cafes & Kitchen Display',
                            'description' => 'Dining halls and tables, meal add-ons, dine-in, takeaway, and delivery flows, plus a live kitchen screen.',
                        ],
                        [
                            'key' => 'inventory',
                            'title' => 'Multi-Branch Inventory & Purchasing',
                            'description' => 'Purchase orders and supplier bills, branch stock transfers, barcode inventory counts, labels, and expiry tracking.',
                        ],
                    ],
                ],
                'meta' => [],
            ],
            'cms_faq' => [
                'group' => 'cms_faq',
                'ar' => [
                    'title' => 'الأسئلة الشائعة',
                    'items' => [
                        [
                            'question' => 'هل يستمر الكاشير بالعمل إذا انقطع الاتصال بالإنترنت؟',
                            'answer' => 'نعم، يستمر الكاشير بإتمام المبيعات وطباعة الإيصالات الضريبية المزودة برمز الاستجابة الضريبي بشكل طبيعي دون توقف، وفور عودة الشبكة تُرفع جميع المبيعات تلقائياً إلى حسابك السحابي دون أي تكرار.',
                        ],
                        [
                            'question' => 'كم يستغرق تفعيل حساب منشأتي والبدء الفعلي بالعمل؟',
                            'answer' => 'تستطيع اختيار الباقة المناسبة وإتمام الاشتراك وإدخال بيانات منشأتك خلال أقل من 3 دقائق فقط، لتدخل مباشرة إلى مساحة عملك الجاهزة بدليل الحسابات والإعدادات الضريبية.',
                        ],
                        [
                            'question' => 'كيف تضمن المنصة خصوصية وأمان بيانات منشأتي المالية؟',
                            'answer' => 'تعمل كل منشأة ضمن مساحة سحابية مستقلة ومعزولة بالكامل برابطها الخاص وصلاحيات موظفيها وتشفير شامل للملفات والنسخ الاحتياطية اليومية.',
                        ],
                        [
                            'question' => 'هل يمكنني الترقية لاحقاً وإضافة فروع أو وحدات جديدة؟',
                            'answer' => 'بالتأكيد، يمكنك التوسع في أي وقت بإضافة فروع جديدة أو تفعيل إدارة المخزون أو نقاط البيع للمطاعم والتجزئة مع الحفاظ الكامل على سجل عملياتك السابق.',
                        ],
                    ],
                ],
                'en' => [
                    'title' => 'Frequently Asked Questions',
                    'items' => [
                        [
                            'question' => 'Does checkout keep working if the internet disconnects?',
                            'answer' => 'Yes. Cashiers continue completing sales and printing compliant tax receipts seamlessly, and all orders sync automatically to your cloud ledger once the connection returns.',
                        ],
                        [
                            'question' => 'How quickly can we launch our company workspace?',
                            'answer' => 'Choose a plan, complete checkout, and enter your business details in under 3 minutes to sign straight into a ready-to-use workspace with preconfigured accounts and tax settings.',
                        ],
                        [
                            'question' => 'How is our company financial data protected?',
                            'answer' => 'Every business operates inside a strictly isolated cloud workspace with its own private web address, role-based staff access, encrypted storage, and automated daily backups.',
                        ],
                        [
                            'question' => 'Can we add branches or upgrade modules as we grow?',
                            'answer' => 'Absolutely. Upgrade your plan or unlock additional branches, registers, inventory tools, or restaurant workflows anytime without losing historical data.',
                        ],
                    ],
                ],
                'meta' => [],
            ],
            'cms_footer' => [
                'group' => 'cms_footer',
                'ar' => [
                    'copyright' => 'جميع الحقوق محفوظة © 2026 منظومة Accounting لإدارة الأعمال والمحاسبة ونقاط البيع.',
                    'address' => 'الرياض، المملكة العربية السعودية',
                    'email' => 'sales@accounting.local',
                    'phone' => '+966 11 000 0000',
                ],
                'en' => [
                    'copyright' => '© 2026 Accounting Business, Inventory & Point of Sale Platform. All rights reserved.',
                    'address' => 'Riyadh, Kingdom of Saudi Arabia',
                    'email' => 'sales@accounting.local',
                    'phone' => '+966 11 000 0000',
                ],
                'meta' => [],
            ],
            'cms_seo' => [
                'group' => 'cms_seo',
                'ar' => [
                    'title' => 'Accounting | منظومة المبيعات والمخزون ونقاط البيع والمحاسبة السحابية',
                    'description' => 'منظومة سحابية متكاملة لإدارة المبيعات والمخزون ونقاط البيع والمحاسبة والفوترة الإلكترونية للأنشطة التجارية في المملكة والخليج.',
                ],
                'en' => [
                    'title' => 'Accounting | Unified Retail, Inventory, Point of Sale & Cloud Accounting',
                    'description' => 'All-in-one cloud platform for sales, multi-branch inventory, point of sale, accounting, and e-invoicing built for Saudi Arabia and the GCC.',
                ],
                'meta' => [],
            ],
            'cms_layout' => [
                'group' => 'cms_layout',
                'ar' => [
                    'title' => 'إعدادات ظهور أقسام الموقع التعريفي',
                ],
                'en' => [
                    'title' => 'Marketing Website Section Visibility',
                ],
                'meta' => [
                    'visibility' => [
                        'hero' => true,
                        'trust_bar' => true,
                        'sectors' => true,
                        'features' => true,
                        'modules' => true,
                        'pricing' => true,
                        'how_it_works' => true,
                        'faq' => true,
                        'contact' => true,
                        'final_cta' => true,
                    ],
                ],
            ],
            'cms_media' => [
                'group' => 'cms_media',
                'ar' => [
                    'title' => 'وسائط وصور الموقع التعريفي',
                ],
                'en' => [
                    'title' => 'Marketing Website Media Assets',
                ],
                'meta' => [
                    'hero_image' => null,
                    'sector_retail' => null,
                    'sector_pharmacy' => null,
                    'sector_fnb' => null,
                    'sector_services' => null,
                ],
            ],
            'contact_form_config' => [
                'group' => 'contact_form',
                'ar' => [
                    'auto_reply' => 'شكراً لتواصلك معنا! تم استلام طلبك بنجاح وسيتواصل معك مستشار المبيعات خلال ساعات العمل الرسمية.',
                ],
                'en' => [
                    'auto_reply' => 'Thank you for reaching out! We have received your request and our sales advisor will reply during business hours.',
                ],
                'meta' => [
                    'show_company_field' => true,
                    'show_phone_field' => true,
                    'show_branches_field' => true,
                    'show_employees_field' => true,
                    'show_plan_selector' => true,
                    'notification_email' => 'sales@accounting.local',
                ],
            ],
            'billing_automation_config' => [
                'group' => 'billing',
                'ar' => [
                    'title' => 'إعدادات أتمتة الفوترة والتجديد والترقية الذاتية',
                ],
                'en' => [
                    'title' => 'Billing Automation, Renewal & Self-Serve Upgrade Settings',
                ],
                'meta' => [
                    'allow_self_serve_upgrades' => true,
                    'auto_renewal_days_before' => 7,
                    'reminder_schedule_days' => [7, 3, 1],
                    'max_reminders_per_invoice' => 5,
                    'auto_suspend_overdue_days' => 0,
                ],
            ],
        ];
    }

    /**
     * Return cached public marketing site payload (branding + bilingual CMS + contact form config + public active plans).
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
     * Return billing automation & hybrid self-serve upgrade configuration.
     *
     * @return array{
     *   allow_self_serve_upgrades: bool,
     *   auto_renewal_days_before: int,
     *   reminder_schedule_days: list<int>,
     *   max_reminders_per_invoice: int,
     *   auto_suspend_overdue_days: int
     * }
     */
    public function getBillingAutomationConfig(): array
    {
        $defaults = self::defaultPlatformSettings()['billing_automation_config']['meta'];
        /** @var PlatformSetting|null $row */
        $row = PlatformSetting::query()->where('key', 'billing_automation_config')->first();
        $meta = is_array($row?->meta) ? $row->meta : [];

        $scheduleRaw = $meta['reminder_schedule_days'] ?? $defaults['reminder_schedule_days'];
        $schedule = [];
        if (is_array($scheduleRaw)) {
            foreach ($scheduleRaw as $day) {
                $val = (int) $day;
                if ($val >= 0 && $val <= 90) {
                    $schedule[] = $val;
                }
            }
        }
        if ($schedule === []) {
            $schedule = [7, 3, 1];
        }
        $schedule = array_values(array_unique($schedule));
        rsort($schedule);

        return [
            'allow_self_serve_upgrades' => array_key_exists('allow_self_serve_upgrades', $meta)
                ? (bool) $meta['allow_self_serve_upgrades']
                : (bool) $defaults['allow_self_serve_upgrades'],
            'auto_renewal_days_before' => max(1, min(60, (int) ($meta['auto_renewal_days_before'] ?? $defaults['auto_renewal_days_before']))),
            'reminder_schedule_days' => $schedule,
            'max_reminders_per_invoice' => max(1, min(20, (int) ($meta['max_reminders_per_invoice'] ?? $defaults['max_reminders_per_invoice']))),
            'auto_suspend_overdue_days' => max(0, min(180, (int) ($meta['auto_suspend_overdue_days'] ?? $defaults['auto_suspend_overdue_days']))),
        ];
    }

    /**
     * Persist updated billing automation settings.
     *
     * @param  array<string, mixed>  $payload
     * @return array{
     *   allow_self_serve_upgrades: bool,
     *   auto_renewal_days_before: int,
     *   reminder_schedule_days: list<int>,
     *   max_reminders_per_invoice: int,
     *   auto_suspend_overdue_days: int
     * }
     */
    public function updateBillingAutomationConfig(array $payload, ?string $adminId = null): array
    {
        $current = $this->getBillingAutomationConfig();
        $defaults = self::defaultPlatformSettings()['billing_automation_config'];

        $merged = [
            'allow_self_serve_upgrades' => array_key_exists('allow_self_serve_upgrades', $payload)
                ? (bool) $payload['allow_self_serve_upgrades']
                : $current['allow_self_serve_upgrades'],
            'auto_renewal_days_before' => array_key_exists('auto_renewal_days_before', $payload)
                ? max(1, min(60, (int) $payload['auto_renewal_days_before']))
                : $current['auto_renewal_days_before'],
            'reminder_schedule_days' => array_key_exists('reminder_schedule_days', $payload) && is_array($payload['reminder_schedule_days'])
                ? array_values(array_unique(array_map('intval', $payload['reminder_schedule_days'])))
                : $current['reminder_schedule_days'],
            'max_reminders_per_invoice' => array_key_exists('max_reminders_per_invoice', $payload)
                ? max(1, min(20, (int) $payload['max_reminders_per_invoice']))
                : $current['max_reminders_per_invoice'],
            'auto_suspend_overdue_days' => array_key_exists('auto_suspend_overdue_days', $payload)
                ? max(0, min(180, (int) $payload['auto_suspend_overdue_days']))
                : $current['auto_suspend_overdue_days'],
        ];

        PlatformSetting::query()->updateOrCreate(
            ['key' => 'billing_automation_config'],
            [
                'group' => 'billing',
                'value_ar' => $defaults['ar'],
                'value_en' => $defaults['en'],
                'meta' => $merged,
                'updated_by' => $adminId,
            ]
        );

        return $this->getBillingAutomationConfig();
    }

    /**
     * @return array<string, mixed>
     */
    public function buildPublicSitePayload(): array
    {
        $settings = PlatformSetting::query()->get()->keyBy('key');
        $defaults = self::defaultPlatformSettings();

        $extract = static function (string $key) use ($settings, $defaults): array {
            /** @var PlatformSetting|null $row */
            $row = $settings->get($key);
            $def = $defaults[$key] ?? ['ar' => [], 'en' => [], 'meta' => []];

            $ar = is_array($row?->value_ar) && $row->value_ar !== []
                ? array_merge($def['ar'], $row->value_ar)
                : $def['ar'];
            $en = is_array($row?->value_en) && $row->value_en !== []
                ? array_merge($def['en'], $row->value_en)
                : $def['en'];
            $meta = is_array($row?->meta) && $row->meta !== []
                ? array_merge($def['meta'], $row->meta)
                : $def['meta'];

            return [
                'ar' => $ar,
                'en' => $en,
                'meta' => $meta,
            ];
        };

        $branding = $extract('branding');
        $brandingMeta = is_array($branding['meta']) ? $branding['meta'] : [];
        $logoLightUrl = $brandingMeta['logo_light_url'] ?? $brandingMeta['logo_url'] ?? null;
        $logoDarkUrl = $brandingMeta['logo_dark_url'] ?? null;
        $faviconUrl = $brandingMeta['favicon_url'] ?? null;
        $brandingMeta['logo_light_url'] = $logoLightUrl;
        $brandingMeta['logo_url'] = $logoLightUrl;
        $brandingMeta['logo_dark_url'] = $logoDarkUrl;
        $brandingMeta['favicon_url'] = $faviconUrl;
        $branding['meta'] = $brandingMeta;
        $branding['logo_light_url'] = $logoLightUrl;
        $branding['logo_dark_url'] = $logoDarkUrl;
        $branding['favicon_url'] = $faviconUrl;

        $layoutSetting = $extract('cms_layout');
        $defaultVisibility = $defaults['cms_layout']['meta']['visibility'];
        $rawVisibility = is_array($layoutSetting['meta']['visibility'] ?? null)
            ? $layoutSetting['meta']['visibility']
            : [];
        $visibility = [];
        foreach ($defaultVisibility as $sectionKey => $defaultEnabled) {
            $visibility[$sectionKey] = array_key_exists($sectionKey, $rawVisibility)
                ? (bool) $rawVisibility[$sectionKey]
                : (bool) $defaultEnabled;
        }

        $mediaSetting = $extract('cms_media');
        $mediaMeta = is_array($mediaSetting['meta']) ? $mediaSetting['meta'] : [];
        $publicMedia = [
            'hero_image' => $mediaMeta['hero_image'] ?? null,
            'sector_retail' => $mediaMeta['sector_retail'] ?? null,
            'sector_pharmacy' => $mediaMeta['sector_pharmacy'] ?? null,
            'sector_fnb' => $mediaMeta['sector_fnb'] ?? null,
            'sector_services' => $mediaMeta['sector_services'] ?? null,
        ];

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

        $contactForm = $extract('contact_form_config');

        return [
            'branding' => $branding,
            'cms' => [
                'hero' => $extract('cms_hero'),
                'features' => $extract('cms_features'),
                'modules' => $extract('cms_modules'),
                'faq' => $extract('cms_faq'),
                'footer' => $extract('cms_footer'),
                'seo' => $extract('cms_seo'),
                'visibility' => $visibility,
                'media' => $publicMedia,
            ],
            'contact_form' => $contactForm,
            'contact_form_config' => $contactForm,
            'plans' => $plans,
        ];
    }
}
