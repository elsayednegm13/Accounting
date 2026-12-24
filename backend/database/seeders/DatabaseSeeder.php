<?php

namespace Database\Seeders;

use App\Core\Tenancy\TenantContext;
use App\Models\SuperAdmin;
use App\Models\Tenant;
use App\Models\User;
use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    /**
     * Seed development Super Admin and two sample Tenants with demo users.
     */
    public function run(): void
    {
        SuperAdmin::query()->updateOrCreate(
            ['email' => strtolower((string) env('SEED_SUPER_ADMIN_EMAIL', 'superadmin@accounting.local'))],
            [
                'name' => (string) env('SEED_SUPER_ADMIN_NAME', 'Platform Super Admin'),
                'password' => (string) env('SEED_SUPER_ADMIN_PASSWORD', 'ChangeMe123!'),
                'is_active' => true,
            ]
        );

        if (! app()->environment(['local', 'testing'])) {
            return;
        }

        /** @var TenantContext $tenantContext */
        $tenantContext = app(TenantContext::class);

        $demoTenants = [
            [
                'tenant' => [
                    'name' => 'شركة أفق للتجارة | Ofoq Trading Co.',
                    'slug' => 'ofoq-trading',
                    'status' => Tenant::STATUS_ACTIVE,
                    'locale' => 'ar',
                    'currency' => 'SAR',
                    'timezone' => 'Asia/Riyadh',
                    'settings' => ['vat_rate' => '15.0000'],
                    'features' => ['pos_retail' => true, 'inventory' => true, 'internal_chat' => true],
                ],
                'user' => [
                    'name' => 'أحمد المدير',
                    'email' => 'owner@ofoq.local',
                    'password' => 'Password123!',
                    'locale' => 'ar',
                ],
            ],
            [
                'tenant' => [
                    'name' => 'مقهى نجد | Najd Cafe',
                    'slug' => 'najd-cafe',
                    'status' => Tenant::STATUS_TRIAL,
                    'locale' => 'ar',
                    'currency' => 'SAR',
                    'timezone' => 'Asia/Riyadh',
                    'settings' => ['vat_rate' => '15.0000'],
                    'features' => ['pos_fnb' => true, 'inventory' => true, 'internal_chat' => false],
                ],
                'user' => [
                    'name' => 'سارة المؤسسة',
                    'email' => 'owner@najdcafe.local',
                    'password' => 'Password123!',
                    'locale' => 'ar',
                ],
            ],
        ];

        foreach ($demoTenants as $entry) {
            /** @var Tenant $tenant */
            $tenant = Tenant::query()->updateOrCreate(
                ['slug' => $entry['tenant']['slug']],
                $entry['tenant']
            );

            $tenantContext->runForTenant($tenant, static function () use ($entry): void {
                $user = User::query()->updateOrCreate(
                    ['email' => $entry['user']['email']],
                    [
                        'name' => $entry['user']['name'],
                        'password' => $entry['user']['password'],
                        'locale' => $entry['user']['locale'],
                        'is_active' => true,
                    ]
                );

                if (! $user->hasVerifiedEmail()) {
                    $user->forceFill(['email_verified_at' => now()])->save();
                }
            });
        }
    }
}
