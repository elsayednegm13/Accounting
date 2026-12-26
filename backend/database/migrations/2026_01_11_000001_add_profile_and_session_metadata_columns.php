<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    protected $connection = 'pgsql_migrator';

    public function up(): void
    {
        Schema::connection('pgsql_migrator')->table('super_admins', function (Blueprint $table): void {
            if (! Schema::connection('pgsql_migrator')->hasColumn('super_admins', 'phone')) {
                $table->string('phone', 40)->nullable()->after('email');
            }
            if (! Schema::connection('pgsql_migrator')->hasColumn('super_admins', 'job_title')) {
                $table->string('job_title', 120)->nullable()->after('phone');
            }
            if (! Schema::connection('pgsql_migrator')->hasColumn('super_admins', 'locale')) {
                $table->string('locale', 10)->default('ar')->after('job_title');
            }
            if (! Schema::connection('pgsql_migrator')->hasColumn('super_admins', 'theme_preference')) {
                $table->string('theme_preference', 16)->default('system')->after('locale');
            }
            if (! Schema::connection('pgsql_migrator')->hasColumn('super_admins', 'avatar_path')) {
                $table->string('avatar_path', 500)->nullable()->after('theme_preference');
            }
        });

        Schema::connection('pgsql_migrator')->table('users', function (Blueprint $table): void {
            if (! Schema::connection('pgsql_migrator')->hasColumn('users', 'theme_preference')) {
                $table->string('theme_preference', 16)->default('system')->after('locale');
            }
        });

        Schema::connection('pgsql_migrator')->table('personal_access_tokens', function (Blueprint $table): void {
            if (! Schema::connection('pgsql_migrator')->hasColumn('personal_access_tokens', 'ip_address')) {
                $table->string('ip_address', 45)->nullable()->after('abilities');
            }
            if (! Schema::connection('pgsql_migrator')->hasColumn('personal_access_tokens', 'user_agent')) {
                $table->string('user_agent', 500)->nullable()->after('ip_address');
            }
        });
    }

    public function down(): void
    {
        Schema::connection('pgsql_migrator')->table('personal_access_tokens', function (Blueprint $table): void {
            $drop = [];
            foreach (['ip_address', 'user_agent'] as $col) {
                if (Schema::connection('pgsql_migrator')->hasColumn('personal_access_tokens', $col)) {
                    $drop[] = $col;
                }
            }
            if ($drop !== []) {
                $table->dropColumn($drop);
            }
        });

        Schema::connection('pgsql_migrator')->table('users', function (Blueprint $table): void {
            if (Schema::connection('pgsql_migrator')->hasColumn('users', 'theme_preference')) {
                $table->dropColumn('theme_preference');
            }
        });

        Schema::connection('pgsql_migrator')->table('super_admins', function (Blueprint $table): void {
            $drop = [];
            foreach (['phone', 'job_title', 'locale', 'theme_preference', 'avatar_path'] as $col) {
                if (Schema::connection('pgsql_migrator')->hasColumn('super_admins', $col)) {
                    $drop[] = $col;
                }
            }
            if ($drop !== []) {
                $table->dropColumn($drop);
            }
        });
    }
};
