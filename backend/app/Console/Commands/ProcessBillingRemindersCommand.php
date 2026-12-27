<?php

namespace App\Console\Commands;

use App\Services\Platform\BillingReminderService;
use Illuminate\Console\Command;

class ProcessBillingRemindersCommand extends Command
{
    protected $signature = 'platform:process-billing-reminders';

    protected $description = 'Mark overdue platform invoices, generate upcoming renewal invoices, dispatch deduplicated payment reminders, and apply optional overdue suspension.';

    public function handle(BillingReminderService $reminderService): int
    {
        $summary = $reminderService->runAutomationCycle();

        $this->info(sprintf(
            'Billing automation completed: overdue=%d, renewals=%d, reminders=%d, suspended=%d',
            $summary['marked_overdue'],
            $summary['renewal_invoices_created'],
            $summary['reminders_sent'],
            $summary['tenants_suspended']
        ));

        return self::SUCCESS;
    }
}
