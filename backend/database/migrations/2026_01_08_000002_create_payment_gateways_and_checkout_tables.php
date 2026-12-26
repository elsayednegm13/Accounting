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
        Schema::connection($this->connection)->create('payment_gateways', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->string('code', 40)->unique();
            $table->string('name_ar', 150);
            $table->string('name_en', 150);
            $table->text('description_ar')->nullable();
            $table->text('description_en')->nullable();
            $table->boolean('is_enabled')->default(false)->index();
            $table->boolean('is_default')->default(false);
            $table->string('mode', 20)->default('sandbox');
            $table->jsonb('supported_currencies')->default('["SAR"]');
            $table->jsonb('public_config')->default('{}');
            $table->text('credentials_encrypted')->nullable();
            $table->integer('sort_order')->default(0);
            $table->uuid('updated_by')->nullable();
            $table->timestamps();

            $table->foreign('updated_by')
                ->references('id')
                ->on('super_admins')
                ->nullOnDelete();
        });

        Schema::connection($this->connection)->create('checkout_sessions', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->string('session_token', 96)->unique();
            $table->string('idempotency_key', 100)->nullable()->unique();
            $table->uuid('plan_id')->index();
            $table->string('billing_cycle', 16)->default('monthly');
            $table->string('gateway_code', 40)->index();
            $table->string('status', 32)->default('pending')->index();
            $table->string('currency', 3)->default('SAR');
            $table->decimal('subtotal', 18, 4)->default(0);
            $table->decimal('tax_rate', 8, 4)->default(15.0000);
            $table->decimal('tax_amount', 18, 4)->default(0);
            $table->decimal('total', 18, 4)->default(0);
            $table->string('payer_name', 255)->nullable();
            $table->string('payer_email', 255)->nullable()->index();
            $table->string('payer_phone', 40)->nullable();
            $table->string('gateway_payment_id', 160)->nullable();
            $table->string('bank_receipt_path', 500)->nullable();
            $table->string('bank_receipt_original_name', 255)->nullable();
            $table->uuid('bank_reviewed_by')->nullable();
            $table->timestamp('bank_reviewed_at')->nullable();
            $table->text('bank_rejection_reason')->nullable();
            $table->string('onboarding_token_hash', 128)->nullable()->unique();
            $table->timestamp('onboarding_expires_at')->nullable();
            $table->uuid('provisioned_tenant_id')->nullable();
            $table->uuid('platform_invoice_id')->nullable();
            $table->timestamp('expires_at');
            $table->jsonb('meta')->default('{}');
            $table->timestamps();

            $table->foreign('plan_id')
                ->references('id')
                ->on('plans')
                ->restrictOnDelete();

            $table->foreign('bank_reviewed_by')
                ->references('id')
                ->on('super_admins')
                ->nullOnDelete();

            $table->foreign('provisioned_tenant_id')
                ->references('id')
                ->on('tenants')
                ->nullOnDelete();

            $table->foreign('platform_invoice_id')
                ->references('id')
                ->on('platform_invoices')
                ->nullOnDelete();

            $table->index(['status', 'created_at'], 'checkout_sessions_status_created_idx');
            $table->index(['gateway_code', 'status'], 'checkout_sessions_gateway_status_idx');
        });

        Schema::connection($this->connection)->create('tenant_handoff_tokens', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->uuid('tenant_id')->index();
            $table->uuid('user_id')->index();
            $table->string('token_hash', 128)->unique();
            $table->timestamp('expires_at')->index();
            $table->timestamp('used_at')->nullable();
            $table->timestamp('created_at')->useCurrent();

            $table->foreign('tenant_id')
                ->references('id')
                ->on('tenants')
                ->cascadeOnDelete();

            $table->foreign('user_id')
                ->references('id')
                ->on('users')
                ->cascadeOnDelete();
        });

        DB::connection($this->connection)->unprepared(<<<'SQL'
            ALTER TABLE payment_gateways
                ADD CONSTRAINT payment_gateways_code_check CHECK (code IN ('moyasar', 'tap', 'stripe', 'paytabs', 'bank_transfer', 'sandbox')),
                ADD CONSTRAINT payment_gateways_mode_check CHECK (mode IN ('sandbox', 'live'));

            ALTER TABLE checkout_sessions
                ADD CONSTRAINT checkout_sessions_cycle_check CHECK (billing_cycle IN ('monthly', 'yearly')),
                ADD CONSTRAINT checkout_sessions_status_check CHECK (status IN ('pending', 'awaiting_bank_approval', 'paid', 'completed', 'failed', 'expired'));
        SQL);
    }

    public function down(): void
    {
        Schema::connection($this->connection)->dropIfExists('tenant_handoff_tokens');
        Schema::connection($this->connection)->dropIfExists('checkout_sessions');
        Schema::connection($this->connection)->dropIfExists('payment_gateways');
    }
};
