<?php

namespace App\Services\Platform;

use App\Core\Audit\AuditLogger;
use App\Models\PaymentGateway;
use App\Models\PlatformInvoice;
use App\Models\SuperAdmin;
use App\Models\SuperAdminNotification;
use App\Models\Tenant;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class PlatformInvoiceBankReviewService
{
    private const ALLOWED_EXTENSIONS = ['pdf', 'png', 'jpg', 'jpeg', 'webp'];

    public function __construct(
        private readonly SuperAdminNotificationService $notifications,
        private readonly AuditLogger $auditLogger,
    ) {}

    /**
     * Store a tenant bank transfer receipt privately on a platform invoice and notify Super Admins.
     */
    public function uploadInvoiceBankReceipt(
        PlatformInvoice $invoice,
        Tenant $tenant,
        UploadedFile $file,
        ?User $actor = null,
        ?Request $request = null
    ): PlatformInvoice {
        if ($invoice->tenant_id !== $tenant->id) {
            throw ValidationException::withMessages([
                'invoice' => ['You are not authorized to upload a receipt for this invoice.'],
            ]);
        }

        if (in_array($invoice->status, [PlatformInvoice::STATUS_PAID, PlatformInvoice::STATUS_VOID], true)) {
            throw ValidationException::withMessages([
                'invoice' => ['Cannot upload a bank receipt for a paid or voided invoice.'],
            ]);
        }

        $guessedExt = strtolower((string) ($file->guessExtension() ?: $file->getClientOriginalExtension() ?: ''));
        $ext = in_array($guessedExt, self::ALLOWED_EXTENSIONS, true) ? $guessedExt : 'bin';
        $relativePath = sprintf(
            'platform/invoice-receipts/%s/%s/%s.%s',
            now()->format('Y'),
            now()->format('m'),
            Str::uuid7()->toString(),
            $ext
        );

        Storage::disk('local_private')->put($relativePath, (string) file_get_contents($file->getRealPath()));

        $invoice->forceFill([
            'payment_gateway_code' => PaymentGateway::CODE_BANK_TRANSFER,
            'bank_transfer_status' => PlatformInvoice::BANK_PENDING_REVIEW,
            'bank_receipt_path' => $relativePath,
            'bank_receipt_original_name' => $file->getClientOriginalName(),
            'bank_rejection_reason' => null,
            'bank_reviewed_by' => null,
            'bank_reviewed_at' => null,
        ])->save();

        $this->notifications->notifyAllAdmins(
            type: SuperAdminNotification::TYPE_BANK_TRANSFER_PENDING,
            titleAr: "إيصال تحويل بنكي للفاتورة {$invoice->invoice_number}",
            titleEn: "Bank receipt uploaded for {$invoice->invoice_number}",
            bodyAr: sprintf('رفعت شركة %s إيصال تحويل بنكي للفاتورة %s بمبلغ %s %s بانتظار المراجعة.', $tenant->name, $invoice->invoice_number, number_format((float) $invoice->total, 2), $invoice->currency),
            bodyEn: sprintf('%s uploaded a bank transfer receipt for invoice %s (%s %s).', $tenant->name, $invoice->invoice_number, number_format((float) $invoice->total, 2), $invoice->currency),
            actionUrl: '/billing',
            data: [
                'invoice_id' => $invoice->id,
                'invoice_number' => $invoice->invoice_number,
                'tenant_id' => $tenant->id,
            ],
        );

        $this->auditLogger->record(
            event: 'platform.invoice.bank_receipt_uploaded',
            actor: $actor,
            auditable: $invoice,
            newValues: [
                'invoice_number' => $invoice->invoice_number,
                'bank_transfer_status' => PlatformInvoice::BANK_PENDING_REVIEW,
                'bank_receipt_original_name' => $invoice->bank_receipt_original_name,
            ],
            request: $request,
            tenantId: null,
        );

        return $invoice->fresh(['tenant:id,name,slug,status,settings', 'plan:id,code,name_ar,name_en', 'subscription', 'planChangeRequest']) ?? $invoice;
    }

    /**
     * Validate bank transfer approval preconditions and invoke the atomic invoice payment callback.
     *
     * @param  callable(PlatformInvoice, string, string, SuperAdmin, ?Request): PlatformInvoice  $markPaidCallback
     */
    public function approveInvoiceBankTransfer(
        PlatformInvoice $invoice,
        SuperAdmin $actor,
        callable $markPaidCallback,
        ?string $reference = null,
        ?Request $request = null
    ): PlatformInvoice {
        if ($invoice->status === PlatformInvoice::STATUS_VOID) {
            throw ValidationException::withMessages([
                'invoice' => ['Cannot approve bank transfer on a voided invoice.'],
            ]);
        }

        if ($invoice->bank_transfer_status !== PlatformInvoice::BANK_PENDING_REVIEW && empty($invoice->bank_receipt_path)) {
            throw ValidationException::withMessages([
                'bank_transfer_status' => ['No pending bank transfer receipt found on this invoice.'],
            ]);
        }

        return $markPaidCallback(
            $invoice,
            PaymentGateway::CODE_BANK_TRANSFER,
            $reference ?: ('BANK-'.$invoice->invoice_number),
            $actor,
            $request,
        );
    }

    /**
     * Super Admin rejects an uploaded bank transfer receipt on a platform invoice with a clear reason.
     */
    public function rejectInvoiceBankTransfer(
        PlatformInvoice $invoice,
        SuperAdmin $actor,
        string $reason,
        ?Request $request = null
    ): PlatformInvoice {
        if ($invoice->status === PlatformInvoice::STATUS_PAID) {
            throw ValidationException::withMessages([
                'invoice' => ['Cannot reject a bank transfer for an already paid invoice.'],
            ]);
        }

        $invoice->forceFill([
            'bank_transfer_status' => PlatformInvoice::BANK_REJECTED,
            'bank_rejection_reason' => trim($reason),
            'bank_reviewed_by' => $actor->id,
            'bank_reviewed_at' => now(),
        ])->save();

        $this->auditLogger->record(
            event: 'platform.invoice.bank_transfer_rejected',
            actor: $actor,
            auditable: $invoice,
            newValues: [
                'invoice_number' => $invoice->invoice_number,
                'bank_transfer_status' => PlatformInvoice::BANK_REJECTED,
                'reason' => trim($reason),
            ],
            request: $request,
            tenantId: null,
        );

        return $invoice->fresh(['tenant:id,name,slug,status,settings', 'plan:id,code,name_ar,name_en', 'subscription', 'planChangeRequest']) ?? $invoice;
    }
}
