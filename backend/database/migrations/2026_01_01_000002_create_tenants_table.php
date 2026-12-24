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
        Schema::connection($this->connection)->create('tenants', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->string('name');
            $table->string('slug', 63)->unique();
            $table->string('custom_domain')->nullable()->unique();
            $table->string('status', 20)->default('trial')->index();
            $table->string('locale', 10)->default('ar');
            $table->string('currency', 3)->default('SAR');
            $table->string('timezone', 64)->default('Asia/Riyadh');
            $table->jsonb('settings')->default(DB::raw("'{}'::jsonb"));
            $table->jsonb('features')->default(DB::raw("'{}'::jsonb"));
            $table->timestamps();
            $table->softDeletes();
        });

        DB::connection($this->connection)->statement(
            "ALTER TABLE tenants ADD CONSTRAINT tenants_status_check CHECK (status IN ('trial', 'active', 'grace', 'readonly', 'suspended'))"
        );
    }

    public function down(): void
    {
        Schema::connection($this->connection)->dropIfExists('tenants');
    }
};
