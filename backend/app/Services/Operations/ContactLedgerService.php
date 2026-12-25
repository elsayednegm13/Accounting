<?php

namespace App\Services\Operations;

use App\Models\Contact;
use App\Models\Expense;
use App\Models\Invoice;
use App\Models\Payment;
use Carbon\CarbonImmutable;

class ContactLedgerService
{
    /**
     * Build chronological statement for a customer or supplier with exact bcmath running balance.
     *
     * @return array<string, mixed>
     */
    public function getStatement(Contact $contact): array
    {
        $entries = [];

        // Posted Invoices & Credit Notes
        $invoices = Invoice::query()
            ->where('contact_id', $contact->id)
            ->where('status', '!=', Invoice::STATUS_DRAFT)
            ->orderBy('issue_date')
            ->get();

        foreach ($invoices as $inv) {
            $isCredit = $inv->document_type === Invoice::DOC_CREDIT_NOTE;
            $entries[] = [
                'id' => $inv->id,
                'date' => $inv->issue_date->format('Y-m-d'),
                'type' => $isCredit ? 'credit_note' : 'invoice',
                'number' => $inv->invoice_number,
                'description' => $isCredit ? ($inv->reason ?: 'إشعار دائن') : 'فاتورة ضريبية',
                'debit' => $isCredit ? '0.0000' : (string) $inv->total,
                'credit' => $isCredit ? (string) $inv->total : '0.0000',
            ];
        }

        // Posted Supplier Payable Bills
        $bills = Expense::query()
            ->where('contact_id', $contact->id)
            ->where('payment_source', Expense::SOURCE_PAYABLE)
            ->where('status', '!=', Expense::STATUS_DRAFT)
            ->orderBy('expense_date')
            ->get();

        foreach ($bills as $bill) {
            $entries[] = [
                'id' => $bill->id,
                'date' => $bill->expense_date->format('Y-m-d'),
                'type' => 'supplier_bill',
                'number' => $bill->expense_number,
                'description' => $bill->vendor_invoice_number ? "فاتورة مورد {$bill->vendor_invoice_number}" : 'فاتورة مورد',
                'debit' => '0.0000',
                'credit' => (string) $bill->total,
            ];
        }

        // Payments (Inbound reduces customer AR -> credit; Outbound reduces supplier AP -> debit)
        $payments = Payment::query()
            ->where('contact_id', $contact->id)
            ->orderBy('payment_date')
            ->get();

        foreach ($payments as $pay) {
            $isInbound = $pay->direction === Payment::DIRECTION_INBOUND;
            $entries[] = [
                'id' => $pay->id,
                'date' => $pay->payment_date->format('Y-m-d'),
                'type' => $isInbound ? 'receipt' : 'payment',
                'number' => $pay->payment_number,
                'description' => $pay->notes ?: ($isInbound ? 'سند قبض' : 'سند صرف'),
                'debit' => $isInbound ? '0.0000' : (string) $pay->amount,
                'credit' => $isInbound ? (string) $pay->amount : '0.0000',
            ];
        }

        usort($entries, static fn (array $a, array $b): int => strcmp($a['date'].$a['number'], $b['date'].$b['number']));

        $running = '0.0000';
        $totalDebit = '0.0000';
        $totalCredit = '0.0000';

        foreach ($entries as &$row) {
            $totalDebit = bcadd($totalDebit, $row['debit'], 4);
            $totalCredit = bcadd($totalCredit, $row['credit'], 4);
            $running = bcadd($running, bcsub($row['debit'], $row['credit'], 4), 4);
            $row['running_balance'] = $running;
        }
        unset($row);

        return [
            'contact' => $contact,
            'total_debit' => $totalDebit,
            'total_credit' => $totalCredit,
            'closing_balance' => $running,
            'entries' => $entries,
        ];
    }

    /**
     * Aging Report in 4 buckets (0-30, 31-60, 61-90, 90+ days) for customers or suppliers.
     *
     * @return array<string, mixed>
     */
    public function getAgingReport(string $type = 'customer', ?string $asOfDate = null): array
    {
        $asOf = $asOfDate ? CarbonImmutable::parse($asOfDate)->startOfDay() : CarbonImmutable::today();
        $bucketsByContact = [];

        if ($type === 'customer') {
            $openDocs = Invoice::query()
                ->with('contact:id,code,name_ar,name_en,phone')
                ->where('document_type', Invoice::DOC_INVOICE)
                ->whereIn('status', [Invoice::STATUS_POSTED, Invoice::STATUS_PARTIALLY_PAID])
                ->where('balance_due', '>', 0)
                ->get();

            foreach ($openDocs as $doc) {
                if ($doc->contact === null) {
                    continue;
                }
                $refDate = CarbonImmutable::parse(($doc->due_date ?? $doc->issue_date)->format('Y-m-d'))->startOfDay();
                $ageDays = max(0, (int) $refDate->diffInDays($asOf, false));
                $this->accumulateBucket($bucketsByContact, $doc->contact, $ageDays, (string) $doc->balance_due);
            }
        } else {
            $openBills = Expense::query()
                ->with('contact:id,code,name_ar,name_en,phone')
                ->where('payment_source', Expense::SOURCE_PAYABLE)
                ->whereIn('status', [Expense::STATUS_POSTED, Expense::STATUS_PARTIALLY_PAID])
                ->where('balance_due', '>', 0)
                ->whereNotNull('contact_id')
                ->get();

            foreach ($openBills as $bill) {
                if ($bill->contact === null) {
                    continue;
                }
                $refDate = CarbonImmutable::parse(($bill->due_date ?? $bill->expense_date)->format('Y-m-d'))->startOfDay();
                $ageDays = max(0, (int) $refDate->diffInDays($asOf, false));
                $this->accumulateBucket($bucketsByContact, $bill->contact, $ageDays, (string) $bill->balance_due);
            }
        }

        $totals = [
            'bucket_0_30' => '0.0000',
            'bucket_31_60' => '0.0000',
            'bucket_61_90' => '0.0000',
            'bucket_90_plus' => '0.0000',
            'total_due' => '0.0000',
        ];

        $rows = array_values($bucketsByContact);
        foreach ($rows as $row) {
            foreach (array_keys($totals) as $key) {
                $totals[$key] = bcadd($totals[$key], $row[$key], 4);
            }
        }

        return [
            'type' => $type,
            'as_of_date' => $asOf->toDateString(),
            'rows' => $rows,
            'totals' => $totals,
        ];
    }

    /**
     * @param  array<string, array<string, mixed>>  $map
     */
    private function accumulateBucket(array &$map, Contact $contact, int $ageDays, string $amount): void
    {
        $cid = $contact->id;
        if (! isset($map[$cid])) {
            $map[$cid] = [
                'contact_id' => $cid,
                'code' => $contact->code,
                'name_ar' => $contact->name_ar,
                'name_en' => $contact->name_en,
                'phone' => $contact->phone,
                'bucket_0_30' => '0.0000',
                'bucket_31_60' => '0.0000',
                'bucket_61_90' => '0.0000',
                'bucket_90_plus' => '0.0000',
                'total_due' => '0.0000',
            ];
        }

        $bucketKey = match (true) {
            $ageDays <= 30 => 'bucket_0_30',
            $ageDays <= 60 => 'bucket_31_60',
            $ageDays <= 90 => 'bucket_61_90',
            default => 'bucket_90_plus',
        };

        $map[$cid][$bucketKey] = bcadd($map[$cid][$bucketKey], $amount, 4);
        $map[$cid]['total_due'] = bcadd($map[$cid]['total_due'], $amount, 4);
    }
}
