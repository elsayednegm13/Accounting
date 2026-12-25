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
        Schema::connection($this->connection)->table('tenants', function (Blueprint $table) {
            $table->uuid('plan_id')->nullable()->after('status')->index();
            $table->timestamp('trial_ends_at')->nullable()->after('plan_id');
            $table->timestamp('subscription_ends_at')->nullable()->after('trial_ends_at');
            $table->jsonb('branding')->default(DB::raw("'{}'::jsonb"))->after('features');

            $table->foreign('plan_id')
                ->references('id')
                ->on('plans')
                ->nullOnDelete();
        });
    }

    public function down(): void
    {
        Schema::connection($this->connection)->table('tenants', function (Blueprint $table) {
            $table->dropForeign(['plan_id']);
            $table->dropColumn(['plan_id', 'trial_ends_at', 'subscription_ends_at', 'branding']);
        });
    }
};
