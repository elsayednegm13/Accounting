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
        Schema::connection($this->connection)->create('tenant_roles', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('tenant_id')->index();
            $table->string('code', 64);
            $table->string('name_ar');
            $table->string('name_en');
            $table->jsonb('permissions')->default(DB::raw("'[]'::jsonb"));
            $table->boolean('is_system')->default(false)->index();
            $table->timestamps();

            $table->foreign('tenant_id')
                ->references('id')
                ->on('tenants')
                ->cascadeOnDelete();

            $table->unique(['tenant_id', 'code'], 'tenant_roles_tenant_code_unique');
        });

        Schema::connection($this->connection)->create('tenant_role_user', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('tenant_id')->index();
            $table->uuid('user_id')->index();
            $table->uuid('role_id')->index();
            $table->timestamps();

            $table->foreign('tenant_id')
                ->references('id')
                ->on('tenants')
                ->cascadeOnDelete();

            $table->foreign('user_id')
                ->references('id')
                ->on('users')
                ->cascadeOnDelete();

            $table->foreign('role_id')
                ->references('id')
                ->on('tenant_roles')
                ->cascadeOnDelete();

            $table->unique(['tenant_id', 'user_id', 'role_id'], 'tenant_role_user_unique');
        });

        Schema::connection($this->connection)->table('users', function (Blueprint $table) {
            $table->uuid('default_branch_id')->nullable()->after('locale')->index();
            $table->string('phone', 40)->nullable()->after('default_branch_id');
            $table->string('job_title', 120)->nullable()->after('phone');
            $table->uuid('avatar_file_id')->nullable()->after('job_title');

            $table->foreign('default_branch_id')
                ->references('id')
                ->on('branches')
                ->nullOnDelete();
        });

        DB::connection($this->connection)->unprepared(<<<'SQL'
            ALTER TABLE tenant_roles ENABLE ROW LEVEL SECURITY;
            ALTER TABLE tenant_roles FORCE ROW LEVEL SECURITY;

            DROP POLICY IF EXISTS tenant_roles_tenant_isolation ON tenant_roles;
            CREATE POLICY tenant_roles_tenant_isolation ON tenant_roles
                USING (tenant_id::text = NULLIF(current_setting('app.current_tenant_id', true), ''))
                WITH CHECK (tenant_id::text = NULLIF(current_setting('app.current_tenant_id', true), ''));

            ALTER TABLE tenant_role_user ENABLE ROW LEVEL SECURITY;
            ALTER TABLE tenant_role_user FORCE ROW LEVEL SECURITY;

            DROP POLICY IF EXISTS tenant_role_user_tenant_isolation ON tenant_role_user;
            CREATE POLICY tenant_role_user_tenant_isolation ON tenant_role_user
                USING (tenant_id::text = NULLIF(current_setting('app.current_tenant_id', true), ''))
                WITH CHECK (tenant_id::text = NULLIF(current_setting('app.current_tenant_id', true), ''));
        SQL);
    }

    public function down(): void
    {
        DB::connection($this->connection)->unprepared(<<<'SQL'
            DROP POLICY IF EXISTS tenant_role_user_tenant_isolation ON tenant_role_user;
            ALTER TABLE tenant_role_user NO FORCE ROW LEVEL SECURITY;
            ALTER TABLE tenant_role_user DISABLE ROW LEVEL SECURITY;

            DROP POLICY IF EXISTS tenant_roles_tenant_isolation ON tenant_roles;
            ALTER TABLE tenant_roles NO FORCE ROW LEVEL SECURITY;
            ALTER TABLE tenant_roles DISABLE ROW LEVEL SECURITY;
        SQL);

        Schema::connection($this->connection)->table('users', function (Blueprint $table) {
            $table->dropForeign(['default_branch_id']);
            $table->dropColumn(['default_branch_id', 'phone', 'job_title', 'avatar_file_id']);
        });

        Schema::connection($this->connection)->dropIfExists('tenant_role_user');
        Schema::connection($this->connection)->dropIfExists('tenant_roles');
    }
};
