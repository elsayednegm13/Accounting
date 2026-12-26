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
        Schema::connection($this->connection)->create('platform_subscriptions', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('tenant_id')->index();
            $table->uuid('plan_id')->index();
            $table->string('billing_cycle', 16)->default('monthly');
            $table->string('status', 20)->default('active')->index();
            $table->decimal('price_amount', 18, 4)->default(0);
            $table->string('currency', 3)->default('SAR');
            $table->timestamp('starts_at');
            $table->timestamp('ends_at');
            $table->boolean('auto_renew')->default(true);
            $table->timestamp('cancelled_at')->nullable();
            $table->text('notes')->nullable();
            $table->uuid('created_by')->nullable();
            $table->timestamps();

            $table->foreign('tenant_id')
                ->references('id')
                ->on('tenants')
                ->cascadeOnDelete();

            $table->foreign('plan_id')
                ->references('id')
                ->on('plans')
                ->restrictOnDelete();

            $table->foreign('created_by')
                ->references('id')
                ->on('super_admins')
                ->nullOnDelete();

            $table->index(['tenant_id', 'status'], 'platform_subscriptions_tenant_status_idx');
        });

        Schema::connection($this->connection)->create('platform_invoices', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->string('invoice_number', 40)->unique();
            $table->uuid('tenant_id')->index();
            $table->uuid('subscription_id')->nullable()->index();
            $table->uuid('plan_id')->nullable()->index();
            $table->string('status', 20)->default('issued')->index();
            $table->date('issue_date')->index();
            $table->date('due_date')->index();
            $table->timestamp('paid_at')->nullable();
            $table->string('currency', 3)->default('SAR');
            $table->decimal('subtotal', 18, 4)->default(0);
            $table->decimal('tax_rate', 8, 4)->default(15.0000);
            $table->decimal('tax_amount', 18, 4)->default(0);
            $table->decimal('total', 18, 4)->default(0);
            $table->string('recipient_email', 255);
            $table->string('payment_gateway_code', 40)->nullable();
            $table->string('payment_reference', 120)->nullable();
            $table->jsonb('line_items')->default('[]');
            $table->text('notes_ar')->nullable();
            $table->text('notes_en')->nullable();
            $table->text('zatca_qr_tlv')->nullable();
            $table->timestamp('last_emailed_at')->nullable();
            $table->uuid('created_by')->nullable();
            $table->timestamps();

            $table->foreign('tenant_id')
                ->references('id')
                ->on('tenants')
                ->cascadeOnDelete();

            $table->foreign('subscription_id')
                ->references('id')
                ->on('platform_subscriptions')
                ->nullOnDelete();

            $table->foreign('plan_id')
                ->references('id')
                ->on('plans')
                ->nullOnDelete();

            $table->foreign('created_by')
                ->references('id')
                ->on('super_admins')
                ->nullOnDelete();

            $table->index(['tenant_id', 'status'], 'platform_invoices_tenant_status_idx');
        });

        DB::connection($this->connection)->unprepared(<<<'SQL'
            ALTER TABLE platform_subscriptions
                ADD CONSTRAINT platform_subscriptions_cycle_check CHECK (billing_cycle IN ('monthly', 'yearly')),
                ADD CONSTRAINT platform_subscriptions_status_check CHECK (status IN ('trial', 'active', 'past_due', 'cancelled', 'expired'));

            ALTER TABLE platform_invoices
                ADD CONSTRAINT platform_invoices_status_check CHECK (status IN ('draft', 'issued', 'paid', 'overdue', 'void'));

            CREATE SEQUENCE IF NOT EXISTS platform_invoice_number_seq START WITH 1 INCREMENT BY 1;
            GRANT USAGE, SELECT ON SEQUENCE platform_invoice_number_seq TO accounting_app;
        SQL);
    }

    public function down(): void
    {
        DB::connection($this->connection)->unprepared('DROP SEQUENCE IF EXISTS platform_invoice_number_seq;');
        Schema::connection($this->connection)->dropIfExists('platform_invoices');
        Schema::connection($this->connection)->dropIfExists('platform_subscriptions');
    }
};
