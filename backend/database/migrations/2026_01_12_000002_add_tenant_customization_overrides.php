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
            $table->string('deployment_preset', 40)->default('full_suite')->after('plan_id')->index();
            $table->jsonb('feature_overrides')->default(DB::raw("'{}'::jsonb"))->after('features');
            $table->jsonb('quota_overrides')->default(DB::raw("'{}'::jsonb"))->after('feature_overrides');
        });

        Schema::connection($this->connection)->table('plans', function (Blueprint $table) {
            $table->string('preset_type', 40)->default('full_suite')->after('code')->index();
        });
    }

    public function down(): void
    {
        Schema::connection($this->connection)->table('plans', function (Blueprint $table) {
            $table->dropColumn('preset_type');
        });

        Schema::connection($this->connection)->table('tenants', function (Blueprint $table) {
            $table->dropColumn(['deployment_preset', 'feature_overrides', 'quota_overrides']);
        });
    }
};
