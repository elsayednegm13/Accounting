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
        Schema::connection($this->connection)->create('platform_mail_configs', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->string('driver', 20)->default('resend');
            $table->boolean('is_active')->default(false);
            $table->string('from_name', 120)->default('Accounting Platform');
            $table->string('from_email', 255)->default('no-reply@accounting.local');
            $table->string('reply_to_email', 255)->nullable();
            $table->string('domain_name', 255)->nullable();
            $table->boolean('domain_verified')->default(false);
            $table->text('credentials_encrypted')->nullable();
            $table->timestamp('last_tested_at')->nullable();
            $table->string('last_test_status', 20)->nullable();
            $table->text('last_test_message')->nullable();
            $table->uuid('updated_by')->nullable();
            $table->timestamps();

            $table->foreign('updated_by')
                ->references('id')
                ->on('super_admins')
                ->nullOnDelete();
        });

        Schema::connection($this->connection)->create('email_delivery_logs', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('tenant_id')->nullable()->index();
            $table->string('recipient_email', 255)->index();
            $table->string('subject', 255);
            $table->string('template_key', 64)->index();
            $table->string('provider', 32)->default('resend');
            $table->string('status', 20)->default('queued')->index();
            $table->string('provider_message_id', 160)->nullable();
            $table->text('error_message')->nullable();
            $table->jsonb('meta')->default('{}');
            $table->timestamp('sent_at')->nullable();
            $table->timestamps();

            $table->foreign('tenant_id')
                ->references('id')
                ->on('tenants')
                ->nullOnDelete();

            $table->index(['status', 'created_at'], 'email_delivery_logs_status_created_idx');
        });

        Schema::connection($this->connection)->create('contact_leads', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->string('lead_number', 40)->unique();
            $table->string('inquiry_type', 32)->default('general')->index();
            $table->string('name', 180);
            $table->string('email', 255)->index();
            $table->string('phone', 40)->nullable();
            $table->string('company_name', 190)->nullable();
            $table->string('employees_count', 40)->nullable();
            $table->integer('branches_count')->nullable();
            $table->uuid('interested_plan_id')->nullable()->index();
            $table->string('subject', 220);
            $table->text('message');
            $table->string('status', 24)->default('new')->index();
            $table->uuid('assigned_to')->nullable();
            $table->text('internal_notes')->nullable();
            $table->uuid('support_ticket_id')->nullable();
            $table->uuid('converted_tenant_id')->nullable();
            $table->uuid('converted_invoice_id')->nullable();
            $table->timestamp('last_replied_at')->nullable();
            $table->timestamps();

            $table->foreign('interested_plan_id')
                ->references('id')
                ->on('plans')
                ->nullOnDelete();

            $table->foreign('assigned_to')
                ->references('id')
                ->on('super_admins')
                ->nullOnDelete();

            $table->foreign('support_ticket_id')
                ->references('id')
                ->on('support_tickets')
                ->nullOnDelete();

            $table->foreign('converted_tenant_id')
                ->references('id')
                ->on('tenants')
                ->nullOnDelete();

            $table->foreign('converted_invoice_id')
                ->references('id')
                ->on('platform_invoices')
                ->nullOnDelete();

            $table->index(['status', 'inquiry_type'], 'contact_leads_status_type_idx');
        });

        Schema::connection($this->connection)->create('super_admin_notifications', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('super_admin_id')->index();
            $table->string('type', 40)->index();
            $table->string('title_ar', 255);
            $table->string('title_en', 255);
            $table->text('body_ar')->nullable();
            $table->text('body_en')->nullable();
            $table->string('action_url', 255)->nullable();
            $table->jsonb('data')->default('{}');
            $table->timestamp('read_at')->nullable();
            $table->timestamps();

            $table->foreign('super_admin_id')
                ->references('id')
                ->on('super_admins')
                ->cascadeOnDelete();

            $table->index(['super_admin_id', 'read_at', 'created_at'], 'sa_notifications_admin_read_idx');
        });

        DB::connection($this->connection)->unprepared(<<<'SQL'
            ALTER TABLE platform_mail_configs
                ADD CONSTRAINT platform_mail_configs_driver_check CHECK (driver IN ('resend', 'smtp', 'log'));

            ALTER TABLE email_delivery_logs
                ADD CONSTRAINT email_delivery_logs_status_check CHECK (status IN ('queued', 'sent', 'failed'));

            ALTER TABLE contact_leads
                ADD CONSTRAINT contact_leads_inquiry_type_check CHECK (inquiry_type IN ('quote_request', 'sales', 'demo_request', 'support', 'general')),
                ADD CONSTRAINT contact_leads_status_check CHECK (status IN ('new', 'contacted', 'quoted', 'converted', 'archived'));

            ALTER TABLE super_admin_notifications
                ADD CONSTRAINT sa_notifications_type_check CHECK (type IN ('new_lead', 'new_ticket', 'bank_transfer_pending', 'new_subscription', 'payment_received', 'invoice_emailed', 'system'));

            CREATE SEQUENCE IF NOT EXISTS contact_lead_number_seq START WITH 1 INCREMENT BY 1;
            GRANT USAGE, SELECT ON SEQUENCE contact_lead_number_seq TO accounting_app;

            ALTER TABLE platform_settings DROP CONSTRAINT IF EXISTS platform_settings_group_check;
            ALTER TABLE platform_settings
                ADD CONSTRAINT platform_settings_group_check CHECK ("group" IN ('branding', 'cms_hero', 'cms_features', 'cms_modules', 'cms_faq', 'cms_footer', 'cms_seo', 'contact_form'));
        SQL);
    }

    public function down(): void
    {
        DB::connection($this->connection)->unprepared('DROP SEQUENCE IF EXISTS contact_lead_number_seq;');
        Schema::connection($this->connection)->dropIfExists('super_admin_notifications');
        Schema::connection($this->connection)->dropIfExists('contact_leads');
        Schema::connection($this->connection)->dropIfExists('email_delivery_logs');
        Schema::connection($this->connection)->dropIfExists('platform_mail_configs');
    }
};
