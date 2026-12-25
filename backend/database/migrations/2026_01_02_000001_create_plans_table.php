<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    protected $connection = 'pgsql_migrator';

    public function up(): void
    {
        Schema::connection($this->connection)->create('plans', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->string('code', 64)->unique();
            $table->string('name_ar');
            $table->string('name_en');
            $table->text('description_ar')->nullable();
            $table->text('description_en')->nullable();
            $table->decimal('price_monthly', 18, 4)->default(0);
            $table->decimal('price_yearly', 18, 4)->default(0);
            $table->string('currency', 3)->default('SAR');
            $table->unsignedInteger('trial_days')->default(14);
            $table->boolean('is_public')->default(true)->index();
            $table->boolean('is_active')->default(true)->index();
            $table->integer('sort_order')->default(0)->index();
            $table->jsonb('quotas')->default(DB::raw("'{}'::jsonb"));
            $table->jsonb('features')->default(DB::raw("'{}'::jsonb"));
            $table->timestamps();
        });

        DB::connection($this->connection)->statement(
            'ALTER TABLE plans ADD CONSTRAINT plans_prices_non_negative_check CHECK (price_monthly >= 0 AND price_yearly >= 0 AND trial_days >= 0)'
        );
    }

    public function down(): void
    {
        Schema::connection($this->connection)->dropIfExists('plans');
    }
};
