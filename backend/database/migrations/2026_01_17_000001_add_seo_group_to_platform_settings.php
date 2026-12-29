<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    protected $connection = 'pgsql_migrator';

    public function up(): void
    {
        DB::connection($this->connection)->unprepared(<<<'SQL'
            ALTER TABLE platform_settings DROP CONSTRAINT IF EXISTS platform_settings_group_check;
            ALTER TABLE platform_settings
                ADD CONSTRAINT platform_settings_group_check CHECK ("group" IN (
                    'branding',
                    'cms_hero',
                    'cms_features',
                    'cms_modules',
                    'cms_faq',
                    'cms_footer',
                    'cms_seo',
                    'seo',
                    'contact_form',
                    'billing',
                    'cms_layout',
                    'cms_sectors',
                    'cms_media'
                ));
        SQL);
    }

    public function down(): void
    {
        DB::connection($this->connection)->unprepared(<<<'SQL'
            ALTER TABLE platform_settings DROP CONSTRAINT IF EXISTS platform_settings_group_check;
            ALTER TABLE platform_settings
                ADD CONSTRAINT platform_settings_group_check CHECK ("group" IN (
                    'branding',
                    'cms_hero',
                    'cms_features',
                    'cms_modules',
                    'cms_faq',
                    'cms_footer',
                    'cms_seo',
                    'contact_form',
                    'billing',
                    'cms_layout',
                    'cms_sectors',
                    'cms_media'
                ));
        SQL);
    }
};
