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
        Schema::connection($this->connection)->create('plan_change_requests', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->string('request_number', 40)->unique();
            $table->uuid('tenant_id')->index();
            $table->uuid('requested_by_user_id')->nullable();
            $table->uuid('current_plan_id')->nullable();
            $table->uuid('requested_plan_id');
            $table->string('billing_cycle', 20)->default('monthly');
            $table->string('change_type', 24)->default('upgrade');
            $table->string('approval_mode', 24)->default('admin_review');
            $table->string('status', 30)->default('pending');
            $table->jsonb('quota_conflicts')->default('[]');
            $table->decimal('custom_price_override', 18, 4)->nullable();
            $table->text('tenant_notes')->nullable();
            $table->text('admin_notes')->nullable();
            $table->text('rejection_reason')->nullable();
            $table->uuid('platform_invoice_id')->nullable();
            $table->uuid('reviewed_by')->nullable();
            $table->timestamp('reviewed_at')->nullable();
            $table->timestamp('completed_at')->nullable();
            $table->timestamps();

            $table->foreign('tenant_id')
                ->references('id')
                ->on('tenants')
                ->cascadeOnDelete();

            $table->foreign('requested_by_user_id')
                ->references('id')
                ->on('users')
                ->nullOnDelete();

            $table->foreign('current_plan_id')
                ->references('id')
                ->on('plans')
                ->nullOnDelete();

            $table->foreign('requested_plan_id')
                ->references('id')
                ->on('plans')
                ->restrictOnDelete();

            $table->foreign('platform_invoice_id')
                ->references('id')
                ->on('platform_invoices')
                ->nullOnDelete();

            $table->foreign('reviewed_by')
                ->references('id')
                ->on('super_admins')
                ->nullOnDelete();

            $table->index(['tenant_id', 'status'], 'pcr_tenant_status_idx');
            $table->index(['status', 'created_at'], 'pcr_status_created_idx');
        });

        Schema::connection($this->connection)->table('platform_invoices', function (Blueprint $table) {
            $table->string('invoice_purpose', 30)->default('subscription')->after('status');
            $table->string('billing_cycle', 20)->default('monthly')->after('invoice_purpose');
            $table->uuid('plan_change_request_id')->nullable()->after('plan_id');
            $table->integer('reminder_count')->default(0)->after('last_emailed_at');
            $table->timestamp('last_reminded_at')->nullable()->after('reminder_count');
            $table->string('bank_transfer_status', 30)->nullable()->after('last_reminded_at');
            $table->string('bank_receipt_path', 500)->nullable()->after('bank_transfer_status');
            $table->string('bank_receipt_original_name', 255)->nullable()->after('bank_receipt_path');
            $table->text('bank_rejection_reason')->nullable()->after('bank_receipt_original_name');
            $table->uuid('bank_reviewed_by')->nullable()->after('bank_rejection_reason');
            $table->timestamp('bank_reviewed_at')->nullable()->after('bank_reviewed_by');
            $table->string('payment_idempotency_key', 120)->nullable()->after('payment_reference');

            $table->foreign('plan_change_request_id')
                ->references('id')
                ->on('plan_change_requests')
                ->nullOnDelete();

            $table->foreign('bank_reviewed_by')
                ->references('id')
                ->on('super_admins')
                ->nullOnDelete();

            $table->index(['tenant_id', 'invoice_purpose', 'status'], 'platform_invoices_tenant_purpose_status_idx');
            $table->index('bank_transfer_status', 'platform_invoices_bank_status_idx');
        });

        DB::connection($this->connection)->unprepared(<<<'SQL'
            ALTER TABLE plan_change_requests
                ADD CONSTRAINT pcr_billing_cycle_check CHECK (billing_cycle IN ('monthly', 'yearly')),
                ADD CONSTRAINT pcr_change_type_check CHECK (change_type IN ('upgrade', 'downgrade', 'preset_switch', 'custom_request')),
                ADD CONSTRAINT pcr_approval_mode_check CHECK (approval_mode IN ('auto_self_serve', 'admin_review')),
                ADD CONSTRAINT pcr_status_check CHECK (status IN ('pending', 'approved_awaiting_payment', 'completed', 'rejected', 'cancelled'));

            ALTER TABLE platform_invoices
                ADD CONSTRAINT platform_invoices_purpose_check CHECK (invoice_purpose IN ('subscription', 'renewal', 'plan_change', 'custom')),
                ADD CONSTRAINT platform_invoices_billing_cycle_check CHECK (billing_cycle IN ('monthly', 'yearly')),
                ADD CONSTRAINT platform_invoices_bank_status_check CHECK (bank_transfer_status IS NULL OR bank_transfer_status IN ('pending_review', 'approved', 'rejected'));

            CREATE SEQUENCE IF NOT EXISTS plan_change_request_number_seq START WITH 1 INCREMENT BY 1;
            GRANT USAGE, SELECT ON SEQUENCE plan_change_request_number_seq TO accounting_app;

            ALTER TABLE platform_settings DROP CONSTRAINT IF EXISTS platform_settings_group_check;
            ALTER TABLE platform_settings
                ADD CONSTRAINT platform_settings_group_check CHECK ("group" IN ('branding', 'cms_hero', 'cms_features', 'cms_modules', 'cms_faq', 'cms_footer', 'cms_seo', 'contact_form', 'billing'));

            ALTER TABLE super_admin_notifications DROP CONSTRAINT IF EXISTS sa_notifications_type_check;
            ALTER TABLE super_admin_notifications
                ADD CONSTRAINT sa_notifications_type_check CHECK (type IN ('new_lead', 'new_ticket', 'bank_transfer_pending', 'new_subscription', 'payment_received', 'invoice_emailed', 'plan_change_requested', 'system'));
        SQL);
    }

    public function down(): void
    {
        DB::connection($this->connection)->unprepared(<<<'SQL'
            ALTER TABLE platform_invoices
                DROP CONSTRAINT IF EXISTS platform_invoices_purpose_check,
                DROP CONSTRAINT IF EXISTS platform_invoices_billing_cycle_check,
                DROP CONSTRAINT IF EXISTS platform_invoices_bank_status_check;

            DROP SEQUENCE IF EXISTS plan_change_request_number_seq;

            ALTER TABLE platform_settings DROP CONSTRAINT IF EXISTS platform_settings_group_check;
            ALTER TABLE platform_settings
                ADD CONSTRAINT platform_settings_group_check CHECK ("group" IN ('branding', 'cms_hero', 'cms_features', 'cms_modules', 'cms_faq', 'cms_footer', 'cms_seo', 'contact_form'));

            ALTER TABLE super_admin_notifications DROP CONSTRAINT IF EXISTS sa_notifications_type_check;
            ALTER TABLE super_admin_notifications
                ADD CONSTRAINT sa_notifications_type_check CHECK (type IN ('new_lead', 'new_ticket', 'bank_transfer_pending', 'new_subscription', 'payment_received', 'invoice_emailed', 'system'));
        SQL);

        Schema::connection($this->connection)->table('platform_invoices', function (Blueprint $table) {
            $table->dropForeign(['plan_change_request_id']);
            $table->dropForeign(['bank_reviewed_by']);
            $table->dropIndex('platform_invoices_tenant_purpose_status_idx');
            $table->dropIndex('platform_invoices_bank_status_idx');
            $table->dropColumn([
                'invoice_purpose',
                'billing_cycle',
                'plan_change_request_id',
                'reminder_count',
                'last_reminded_at',
                'bank_transfer_status',
                'bank_receipt_path',
                'bank_receipt_original_name',
                'bank_rejection_reason',
                'bank_reviewed_by',
                'bank_reviewed_at',
                'payment_idempotency_key',
            ]);
        });

        Schema::connection($this->connection)->dropIfExists('plan_change_requests');
    }
};
