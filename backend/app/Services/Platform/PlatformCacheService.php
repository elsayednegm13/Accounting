<?php

namespace App\Services\Platform;

use App\Models\Plan;
use App\Models\PlatformSetting;
use Illuminate\Support\Facades\Cache;

class PlatformCacheService
{
    public const PUBLIC_SITE_CACHE_KEY = 'platform:public_site';

    public const PUBLIC_BRANDING_CACHE_KEY = 'platform:public_branding';

    public const DEFAULT_TTL_SECONDS = 600;

    public const DEFAULT_BRAND_NAME_AR = 'أكيورا ستور';

    public const DEFAULT_BRAND_NAME_EN = 'Accura Store';

    public const DEFAULT_WEBSITE_URL = 'https://store-accura.com';

    public const DEFAULT_SUPPORT_EMAIL = 'support@store-accura.com';

    public const DEFAULT_OG_IMAGE_PATH = '/images/accura-og-banner.jpg';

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
                    'platform_name' => self::DEFAULT_BRAND_NAME_AR,
                    'tagline' => 'منظومة المحاسبة والمخزون ونقاط البيع السحابية المتكاملة',
                ],
                'en' => [
                    'platform_name' => self::DEFAULT_BRAND_NAME_EN,
                    'tagline' => 'Cloud Accounting, Inventory & POS Platform',
                ],
                'meta' => [
                    'primary_color' => '#0F766E',
                    'secondary_color' => '#0284C7',
                    'accent_color' => '#0284C7',
                    'logo_url' => null,
                    'logo_light_url' => null,
                    'logo_dark_url' => null,
                    'favicon_url' => null,
                    'radius' => '0.75rem',
                    'vat_number' => '310000000000003',
                    'cr_number' => '',
                    'website_url' => self::DEFAULT_WEBSITE_URL,
                    'support_email' => self::DEFAULT_SUPPORT_EMAIL,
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
                    'copyright' => 'جميع الحقوق محفوظة © 2026 '.self::DEFAULT_BRAND_NAME_AR.' — منظومة المحاسبة والمخزون ونقاط البيع السحابية.',
                    'address' => 'الرياض، المملكة العربية السعودية',
                    'email' => self::DEFAULT_SUPPORT_EMAIL,
                    'phone' => '+966 11 000 0000',
                ],
                'en' => [
                    'copyright' => '© 2026 '.self::DEFAULT_BRAND_NAME_EN.' — Cloud Accounting, Inventory & POS Platform. All rights reserved.',
                    'address' => 'Riyadh, Kingdom of Saudi Arabia',
                    'email' => self::DEFAULT_SUPPORT_EMAIL,
                    'phone' => '+966 11 000 0000',
                ],
                'meta' => [],
            ],
            'cms_seo' => [
                'group' => 'cms_seo',
                'ar' => [
                    'title' => self::DEFAULT_BRAND_NAME_AR.' | منظومة المحاسبة والمخزون ونقاط البيع السحابية',
                    'description' => 'منظومة سحابية متكاملة لإدارة المبيعات والمخزون ونقاط البيع والمحاسبة والفوترة الإلكترونية للأنشطة التجارية في المملكة والخليج.',
                ],
                'en' => [
                    'title' => self::DEFAULT_BRAND_NAME_EN.' | Cloud Accounting, Inventory & POS Platform',
                    'description' => 'All-in-one cloud platform for retail sales, multi-branch inventory, point of sale, accounting, and e-invoicing built for Saudi Arabia and the GCC.',
                ],
                'meta' => [],
            ],
            'seo' => [
                'group' => 'seo',
                'ar' => [
                    'meta_title' => self::DEFAULT_BRAND_NAME_AR.' | منظومة المحاسبة والمخزون ونقاط البيع السحابية',
                    'meta_description' => 'منظومة سحابية متكاملة لإدارة المبيعات والمخزون ونقاط البيع والمحاسبة والفوترة الإلكترونية للأنشطة التجارية في المملكة والخليج.',
                    'keywords' => 'أكيورا ستور, برنامج محاسبة سحابي, نقاط بيع, كاشير, الفوترة الإلكترونية, إدارة المخزون, السعودية',
                ],
                'en' => [
                    'meta_title' => self::DEFAULT_BRAND_NAME_EN.' | Cloud Accounting, Inventory & POS Platform',
                    'meta_description' => 'All-in-one cloud platform for retail sales, multi-branch inventory, point of sale, accounting, and e-invoicing built for Saudi Arabia and the GCC.',
                    'keywords' => 'Accura Store, cloud accounting, point of sale, POS, inventory management, e-invoicing, Saudi Arabia, GCC',
                ],
                'meta' => [
                    'canonical_base_url' => self::DEFAULT_WEBSITE_URL,
                    'twitter_handle' => '',
                    'google_site_verification' => '',
                    'robots_index' => true,
                ],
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
                    'og_image' => null,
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
                    'notification_email' => self::DEFAULT_SUPPORT_EMAIL,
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
        Cache::forget(self::PUBLIC_BRANDING_CACHE_KEY);
    }

    /**
     * Lightweight Redis-cached public branding payload consumed by all 4 apps, emails, and PDFs.
     *
     * @return array{
     *   name_ar: string,
     *   name_en: string,
     *   tagline_ar: string,
     *   tagline_en: string,
     *   primary_color: string,
     *   secondary_color: string,
     *   accent_color: string,
     *   radius: string,
     *   logo_light_url: string|null,
     *   logo_dark_url: string|null,
     *   favicon_url: string|null,
     *   og_image_url: string,
     *   website_url: string,
     *   support_email: string
     * }
     */
    public function getPublicBrandingPayload(): array
    {
        /** @var array{name_ar: string, name_en: string, tagline_ar: string, tagline_en: string, primary_color: string, secondary_color: string, accent_color: string, radius: string, logo_light_url: string|null, logo_dark_url: string|null, favicon_url: string|null, og_image_url: string, website_url: string, support_email: string} $payload */
        $payload = Cache::remember(
            self::PUBLIC_BRANDING_CACHE_KEY,
            self::DEFAULT_TTL_SECONDS,
            fn (): array => $this->buildPublicBrandingPayload()
        );

        return $payload;
    }

    /**
     * @return array{
     *   name_ar: string,
     *   name_en: string,
     *   tagline_ar: string,
     *   tagline_en: string,
     *   primary_color: string,
     *   secondary_color: string,
     *   accent_color: string,
     *   radius: string,
     *   logo_light_url: string|null,
     *   logo_dark_url: string|null,
     *   favicon_url: string|null,
     *   og_image_url: string,
     *   website_url: string,
     *   support_email: string
     * }
     */
    public function buildPublicBrandingPayload(): array
    {
        $defaults = self::defaultPlatformSettings();
        $rows = PlatformSetting::query()
            ->whereIn('key', ['branding', 'cms_media', 'cms_footer', 'seo'])
            ->get()
            ->keyBy('key');

        /** @var PlatformSetting|null $brandingRow */
        $brandingRow = $rows->get('branding');
        /** @var PlatformSetting|null $mediaRow */
        $mediaRow = $rows->get('cms_media');
        /** @var PlatformSetting|null $footerRow */
        $footerRow = $rows->get('cms_footer');
        /** @var PlatformSetting|null $seoRow */
        $seoRow = $rows->get('seo');

        $bAr = array_merge($defaults['branding']['ar'], is_array($brandingRow?->value_ar) ? $brandingRow->value_ar : []);
        $bEn = array_merge($defaults['branding']['en'], is_array($brandingRow?->value_en) ? $brandingRow->value_en : []);
        $bMeta = array_merge($defaults['branding']['meta'], is_array($brandingRow?->meta) ? $brandingRow->meta : []);
        $mediaMeta = array_merge($defaults['cms_media']['meta'], is_array($mediaRow?->meta) ? $mediaRow->meta : []);
        $seoMeta = array_merge($defaults['seo']['meta'], is_array($seoRow?->meta) ? $seoRow->meta : []);

        $primaryRaw = (string) ($bMeta['primary_color'] ?? '#0F766E');
        $primaryColor = preg_match('/^#[0-9A-Fa-f]{6}$/', $primaryRaw) === 1 ? $primaryRaw : '#0F766E';
        $accentRaw = (string) ($bMeta['accent_color'] ?? $bMeta['secondary_color'] ?? '#0284C7');
        $accentColor = preg_match('/^#[0-9A-Fa-f]{6}$/', $accentRaw) === 1 ? $accentRaw : '#0284C7';
        $secondaryRaw = (string) ($bMeta['secondary_color'] ?? $accentColor);
        $secondaryColor = preg_match('/^#[0-9A-Fa-f]{6}$/', $secondaryRaw) === 1 ? $secondaryRaw : $accentColor;

        $logoLight = $bMeta['logo_light_url'] ?? $bMeta['logo_url'] ?? null;
        $logoDark = $bMeta['logo_dark_url'] ?? null;
        $favicon = $bMeta['favicon_url'] ?? null;
        $customOg = is_string($mediaMeta['og_image'] ?? null) && trim($mediaMeta['og_image']) !== ''
            ? trim($mediaMeta['og_image'])
            : null;

        $websiteUrl = trim((string) ($bMeta['website_url'] ?? $seoMeta['canonical_base_url'] ?? self::DEFAULT_WEBSITE_URL));
        if ($websiteUrl === '') {
            $websiteUrl = self::DEFAULT_WEBSITE_URL;
        }

        $supportEmail = trim((string) ($bMeta['support_email'] ?? data_get($footerRow?->value_ar, 'email') ?? self::DEFAULT_SUPPORT_EMAIL));
        if ($supportEmail === '') {
            $supportEmail = self::DEFAULT_SUPPORT_EMAIL;
        }

        return [
            'name_ar' => trim((string) ($bAr['platform_name'] ?? self::DEFAULT_BRAND_NAME_AR)) ?: self::DEFAULT_BRAND_NAME_AR,
            'name_en' => trim((string) ($bEn['platform_name'] ?? self::DEFAULT_BRAND_NAME_EN)) ?: self::DEFAULT_BRAND_NAME_EN,
            'tagline_ar' => (string) ($bAr['tagline'] ?? $defaults['branding']['ar']['tagline']),
            'tagline_en' => (string) ($bEn['tagline'] ?? $defaults['branding']['en']['tagline']),
            'primary_color' => $primaryColor,
            'secondary_color' => $secondaryColor,
            'accent_color' => $accentColor,
            'radius' => (string) ($bMeta['radius'] ?? '0.75rem'),
            'logo_light_url' => is_string($logoLight) && trim($logoLight) !== '' ? trim($logoLight) : null,
            'logo_dark_url' => is_string($logoDark) && trim($logoDark) !== '' ? trim($logoDark) : null,
            'favicon_url' => is_string($favicon) && trim($favicon) !== '' ? trim($favicon) : null,
            'og_image_url' => $customOg ?? self::DEFAULT_OG_IMAGE_PATH,
            'website_url' => rtrim($websiteUrl, '/'),
            'support_email' => $supportEmail,
        ];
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
        $brandingMeta['secondary_color'] = $brandingMeta['secondary_color'] ?? $brandingMeta['accent_color'] ?? '#0284C7';
        $brandingMeta['website_url'] = $brandingMeta['website_url'] ?? self::DEFAULT_WEBSITE_URL;
        $brandingMeta['support_email'] = $brandingMeta['support_email'] ?? self::DEFAULT_SUPPORT_EMAIL;
        $branding['meta'] = $brandingMeta;
        $branding['logo_light_url'] = $logoLightUrl;
        $branding['logo_dark_url'] = $logoDarkUrl;
        $branding['favicon_url'] = $faviconUrl;

        $brandNameAr = trim((string) ($branding['ar']['platform_name'] ?? self::DEFAULT_BRAND_NAME_AR)) ?: self::DEFAULT_BRAND_NAME_AR;
        $brandNameEn = trim((string) ($branding['en']['platform_name'] ?? self::DEFAULT_BRAND_NAME_EN)) ?: self::DEFAULT_BRAND_NAME_EN;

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
            'og_image' => $mediaMeta['og_image'] ?? null,
            'hero_image' => $mediaMeta['hero_image'] ?? null,
            'sector_retail' => $mediaMeta['sector_retail'] ?? null,
            'sector_pharmacy' => $mediaMeta['sector_pharmacy'] ?? null,
            'sector_fnb' => $mediaMeta['sector_fnb'] ?? null,
            'sector_services' => $mediaMeta['sector_services'] ?? null,
        ];

        // Dynamic footer copyright follows branding name automatically unless explicitly customized
        $footer = $extract('cms_footer');
        $defaultFooterAr = $defaults['cms_footer']['ar']['copyright'];
        $defaultFooterEn = $defaults['cms_footer']['en']['copyright'];
        $currCopyAr = (string) ($footer['ar']['copyright'] ?? '');
        $currCopyEn = (string) ($footer['en']['copyright'] ?? '');
        if ($currCopyAr === '' || $currCopyAr === $defaultFooterAr || str_contains($currCopyAr, '{platform_name}')) {
            $footer['ar']['copyright'] = str_contains($currCopyAr, '{platform_name}')
                ? str_replace('{platform_name}', $brandNameAr, $currCopyAr)
                : "جميع الحقوق محفوظة © 2026 {$brandNameAr} — منظومة المحاسبة والمخزون ونقاط البيع السحابية.";
        }
        if ($currCopyEn === '' || $currCopyEn === $defaultFooterEn || str_contains($currCopyEn, '{platform_name}')) {
            $footer['en']['copyright'] = str_contains($currCopyEn, '{platform_name}')
                ? str_replace('{platform_name}', $brandNameEn, $currCopyEn)
                : "© 2026 {$brandNameEn} — Cloud Accounting, Inventory & POS Platform. All rights reserved.";
        }

        // Resolve canonical SEO configuration (`seo` setting + fallback to `cms_seo`)
        $seoSetting = $extract('seo');
        $legacySeo = $extract('cms_seo');
        $seoMeta = is_array($seoSetting['meta']) ? $seoSetting['meta'] : [];
        $canonicalBaseUrl = rtrim(
            trim((string) ($seoMeta['canonical_base_url'] ?? $brandingMeta['website_url'] ?? self::DEFAULT_WEBSITE_URL)),
            '/'
        ) ?: self::DEFAULT_WEBSITE_URL;

        $metaTitleAr = trim((string) ($seoSetting['ar']['meta_title'] ?? $legacySeo['ar']['title'] ?? ''))
            ?: "{$brandNameAr} | منظومة المحاسبة والمخزون ونقاط البيع السحابية";
        $metaTitleEn = trim((string) ($seoSetting['en']['meta_title'] ?? $legacySeo['en']['title'] ?? ''))
            ?: "{$brandNameEn} | Cloud Accounting, Inventory & POS Platform";
        $metaDescAr = trim((string) ($seoSetting['ar']['meta_description'] ?? $legacySeo['ar']['description'] ?? ''))
            ?: (string) $defaults['seo']['ar']['meta_description'];
        $metaDescEn = trim((string) ($seoSetting['en']['meta_description'] ?? $legacySeo['en']['description'] ?? ''))
            ?: (string) $defaults['seo']['en']['meta_description'];

        $seoPayload = [
            'meta_title_ar' => $metaTitleAr,
            'meta_title_en' => $metaTitleEn,
            'meta_description_ar' => $metaDescAr,
            'meta_description_en' => $metaDescEn,
            'keywords_ar' => (string) ($seoSetting['ar']['keywords'] ?? $defaults['seo']['ar']['keywords']),
            'keywords_en' => (string) ($seoSetting['en']['keywords'] ?? $defaults['seo']['en']['keywords']),
            'canonical_base_url' => $canonicalBaseUrl,
            'og_image_url' => is_string($publicMedia['og_image']) && trim($publicMedia['og_image']) !== ''
                ? trim($publicMedia['og_image'])
                : self::DEFAULT_OG_IMAGE_PATH,
            'twitter_handle' => trim((string) ($seoMeta['twitter_handle'] ?? '')),
            'google_site_verification' => trim((string) ($seoMeta['google_site_verification'] ?? '')),
            'robots_index' => array_key_exists('robots_index', $seoMeta) ? (bool) $seoMeta['robots_index'] : true,
        ];

        $syncedCmsSeo = [
            'ar' => ['title' => $metaTitleAr, 'description' => $metaDescAr],
            'en' => ['title' => $metaTitleEn, 'description' => $metaDescEn],
            'meta' => $seoMeta,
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
            'seo' => $seoPayload,
            'cms' => [
                'hero' => $extract('cms_hero'),
                'features' => $extract('cms_features'),
                'modules' => $extract('cms_modules'),
                'faq' => $extract('cms_faq'),
                'footer' => $footer,
                'seo' => $syncedCmsSeo,
                'visibility' => $visibility,
                'media' => $publicMedia,
            ],
            'contact_form' => $contactForm,
            'contact_form_config' => $contactForm,
            'plans' => $plans,
        ];
    }
}
