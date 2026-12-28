<?php

namespace Database\Seeders;

use App\Models\ContactLead;
use App\Models\Plan;
use App\Models\PlatformInvoice;
use App\Models\PlatformSubscription;
use App\Models\SuperAdmin;
use App\Models\SuperAdminNotification;
use App\Models\Tenant;
use App\Services\Platform\ContactLeadService;
use App\Services\Platform\PlatformBillingService;
use App\Services\Platform\SuperAdminNotificationService;
use Illuminate\Database\Seeder;

class DemoPlatformCommerceSeeder extends Seeder
{
    public function run(): void
    {
        if (! app()->environment(['local', 'testing'])) {
            return;
        }

        /** @var SuperAdmin|null $superAdmin */
        $superAdmin = SuperAdmin::query()->orderBy('created_at')->first();
        $plans = Plan::query()->whereIn('code', ['business-pos', 'fnb-enterprise'])->get()->keyBy('code');
        $tenants = Tenant::query()->whereIn('slug', ['ofoq-trading', 'najd-cafe'])->get()->keyBy('slug');

        if ($superAdmin === null || ! isset($plans['business-pos'], $plans['fnb-enterprise'], $tenants['ofoq-trading'], $tenants['najd-cafe'])) {
            return;
        }

        /** @var PlatformBillingService $billingService */
        $billingService = app(PlatformBillingService::class);
        /** @var ContactLeadService $leadService */
        $leadService = app(ContactLeadService::class);
        /** @var SuperAdminNotificationService $notifications */
        $notifications = app(SuperAdminNotificationService::class);

        if (! PlatformSubscription::query()->exists()) {
            $ofoqSub = $billingService->createSubscription([
                'tenant_id' => $tenants['ofoq-trading']->id,
                'plan_id' => $plans['business-pos']->id,
                'billing_cycle' => PlatformSubscription::CYCLE_YEARLY,
                'status' => PlatformSubscription::STATUS_ACTIVE,
                'price_amount' => (string) $plans['business-pos']->price_yearly,
                'currency' => 'SAR',
                'starts_at' => now()->subDays(10)->toIso8601String(),
                'ends_at' => now()->addYear()->subDays(10)->toIso8601String(),
                'auto_renew' => true,
                'notes' => 'اشتراك سنوي مفعل لشركة أفق للتجارة',
            ], $superAdmin);

            $najdSub = $billingService->createSubscription([
                'tenant_id' => $tenants['najd-cafe']->id,
                'plan_id' => $plans['fnb-enterprise']->id,
                'billing_cycle' => PlatformSubscription::CYCLE_MONTHLY,
                'status' => PlatformSubscription::STATUS_TRIAL,
                'price_amount' => (string) $plans['fnb-enterprise']->price_monthly,
                'currency' => 'SAR',
                'starts_at' => now()->toIso8601String(),
                'ends_at' => now()->addDays(14)->toIso8601String(),
                'auto_renew' => true,
                'notes' => 'فترة تجريبية مجانية لمقهى نجد',
            ], $superAdmin);

            if (! PlatformInvoice::query()->exists()) {
                $billingService->createInvoice([
                    'tenant_id' => $tenants['ofoq-trading']->id,
                    'subscription_id' => $ofoqSub->id,
                    'plan_id' => $plans['business-pos']->id,
                    'billing_cycle' => PlatformSubscription::CYCLE_YEARLY,
                    'status' => PlatformInvoice::STATUS_PAID,
                    'paid_at' => now()->subDays(10)->toIso8601String(),
                    'payment_gateway_code' => 'bank_transfer',
                    'payment_reference' => 'TRX-OFOQ-2026-01',
                    'recipient_email' => 'owner@ofoq.local',
                    'send_email' => false,
                ], $superAdmin);

                $billingService->createInvoice([
                    'tenant_id' => $tenants['najd-cafe']->id,
                    'subscription_id' => $najdSub->id,
                    'plan_id' => $plans['fnb-enterprise']->id,
                    'billing_cycle' => PlatformSubscription::CYCLE_MONTHLY,
                    'status' => PlatformInvoice::STATUS_ISSUED,
                    'due_date' => now()->addDays(14)->toDateString(),
                    'recipient_email' => 'owner@najdcafe.local',
                    'send_email' => false,
                ], $superAdmin);
            }
        }

        if (! ContactLead::query()->exists()) {
            ContactLead::query()->create([
                'lead_number' => $leadService->generateLeadNumber(),
                'inquiry_type' => ContactLead::TYPE_QUOTE_REQUEST,
                'name' => 'سلطان الدوسري',
                'email' => 'sultan@riyadh-hospitality.local',
                'phone' => '+966554443322',
                'company_name' => 'مجموعة الرياض للضيافة والمطاعم',
                'employees_count' => '25-50',
                'branches_count' => 6,
                'interested_plan_id' => $plans['fnb-enterprise']->id,
                'subject' => 'عرض سعر لربط 6 فروع مع نظام نقاط البيع وشاشة المطبخ',
                'message' => 'نرغب في الحصول على عرض سعر سنوي شامل لتفعيل النظام في 6 فروع بالرياض وجدة مع التدريب.',
                'status' => ContactLead::STATUS_NEW,
            ]);
        }

        if (! SuperAdminNotification::query()->exists()) {
            $notifications->notifyAllAdmins(
                type: SuperAdminNotification::TYPE_NEW_LEAD,
                titleAr: 'طلب عرض سعر جديد من مجموعة الرياض للضيافة',
                titleEn: 'New Quote Request from Riyadh Hospitality Group',
                bodyAr: 'طلب عرض سعر لـ 6 فروع على باقة المطاعم والفروع المتكاملة.',
                bodyEn: 'Quote requested for 6 branches on F&B & Multi-Branch Enterprise.',
                actionUrl: '/leads',
            );
        }
    }
}
