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
        Schema::connection($this->connection)->create('platform_settings', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->string('key', 100)->unique();
            $table->string('group', 40)->index();
            $table->jsonb('value_ar')->default(DB::raw("'{}'::jsonb"));
            $table->jsonb('value_en')->default(DB::raw("'{}'::jsonb"));
            $table->jsonb('meta')->default(DB::raw("'{}'::jsonb"));
            $table->uuid('updated_by')->nullable()->index();
            $table->timestamps();

            $table->foreign('updated_by')
                ->references('id')
                ->on('super_admins')
                ->nullOnDelete();
        });

        DB::connection($this->connection)->statement(
            "ALTER TABLE platform_settings ADD CONSTRAINT platform_settings_group_check CHECK (\"group\" IN ('branding', 'cms_hero', 'cms_features', 'cms_modules', 'cms_faq', 'cms_footer', 'cms_seo'))"
        );
    }

    public function down(): void
    {
        Schema::connection($this->connection)->dropIfExists('platform_settings');
    }
};
