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
        Schema::connection($this->connection)->table('users', function (Blueprint $table) {
            $table->string('branch_access_mode', 20)->default('all')->after('default_branch_id');
        });

        DB::connection($this->connection)->unprepared(<<<'SQL'
            ALTER TABLE users
                DROP CONSTRAINT IF EXISTS users_branch_access_mode_check;
            ALTER TABLE users
                ADD CONSTRAINT users_branch_access_mode_check
                CHECK (branch_access_mode IN ('all', 'assigned'));
        SQL);

        Schema::connection($this->connection)->create('user_branches', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('tenant_id')->index();
            $table->uuid('user_id')->index();
            $table->uuid('branch_id')->index();
            $table->timestamps();

            $table->foreign('tenant_id')
                ->references('id')
                ->on('tenants')
                ->cascadeOnDelete();

            $table->foreign('user_id')
                ->references('id')
                ->on('users')
                ->cascadeOnDelete();

            $table->foreign('branch_id')
                ->references('id')
                ->on('branches')
                ->cascadeOnDelete();

            $table->unique(['tenant_id', 'user_id', 'branch_id'], 'user_branches_tenant_user_branch_unique');
        });

        DB::connection($this->connection)->unprepared(<<<'SQL'
            ALTER TABLE user_branches ENABLE ROW LEVEL SECURITY;
            ALTER TABLE user_branches FORCE ROW LEVEL SECURITY;

            DROP POLICY IF EXISTS user_branches_tenant_isolation ON user_branches;
            CREATE POLICY user_branches_tenant_isolation ON user_branches
                USING (tenant_id::text = NULLIF(current_setting('app.current_tenant_id', true), ''))
                WITH CHECK (tenant_id::text = NULLIF(current_setting('app.current_tenant_id', true), ''));
        SQL);
    }

    public function down(): void
    {
        DB::connection($this->connection)->unprepared(<<<'SQL'
            DROP POLICY IF EXISTS user_branches_tenant_isolation ON user_branches;
            ALTER TABLE user_branches NO FORCE ROW LEVEL SECURITY;
            ALTER TABLE user_branches DISABLE ROW LEVEL SECURITY;
        SQL);

        Schema::connection($this->connection)->dropIfExists('user_branches');

        DB::connection($this->connection)->unprepared(<<<'SQL'
            ALTER TABLE users DROP CONSTRAINT IF EXISTS users_branch_access_mode_check;
        SQL);

        Schema::connection($this->connection)->table('users', function (Blueprint $table) {
            $table->dropColumn('branch_access_mode');
        });
    }
};
