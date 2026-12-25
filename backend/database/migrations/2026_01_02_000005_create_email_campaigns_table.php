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
        Schema::connection($this->connection)->create('email_campaigns', function (Blueprint $table) {
            $table->uuid('id')->primary();
            $table->string('title');
            $table->string('subject_ar');
            $table->string('subject_en');
            $table->text('body_ar');
            $table->text('body_en');
            $table->string('audience', 32)->index();
            $table->uuid('plan_id')->nullable()->index();
            $table->string('status', 20)->default('draft')->index();
            $table->unsignedInteger('recipients_count')->default(0);
            $table->unsignedInteger('sent_count')->default(0);
            $table->unsignedInteger('failed_count')->default(0);
            $table->uuid('created_by')->index();
            $table->timestamp('sent_at')->nullable();
            $table->timestamps();

            $table->foreign('plan_id')
                ->references('id')
                ->on('plans')
                ->nullOnDelete();

            $table->foreign('created_by')
                ->references('id')
                ->on('super_admins')
                ->restrictOnDelete();
        });

        DB::connection($this->connection)->statement(
            "ALTER TABLE email_campaigns ADD CONSTRAINT email_campaigns_audience_check CHECK (audience IN ('all_tenants', 'active_tenants', 'trial_tenants', 'plan')), ADD CONSTRAINT email_campaigns_status_check CHECK (status IN ('draft', 'queued', 'sending', 'sent', 'failed'))"
        );
    }

    public function down(): void
    {
        Schema::connection($this->connection)->dropIfExists('email_campaigns');
    }
};
