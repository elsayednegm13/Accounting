<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    /**
     * Orchestrate Super Admin, Saudi Market Plans, Bilingual Platform CMS, and Local Demo Datasets.
     */
    public function run(): void
    {
        $this->call([
            PlansAndCmsSeeder::class,
            DemoTenantsSeeder::class,
            DemoOperationsSeeder::class,
            DemoInventoryPurchasingSeeder::class,
            DemoPlatformCommerceSeeder::class,
        ]);
    }
}
