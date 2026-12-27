import * as React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AccountingUiProvider } from '@accounting/ui';
import { clearSuperAdminApiCache, superAdminApi } from '../src/lib/api';
import { BillingInvoicesPage } from '../src/pages/BillingInvoicesPage';
import { SubscriptionsPage } from '../src/pages/SubscriptionsPage';

describe('Phase 17 (v2.4) — Super Admin Plan Change Review, Reminders & Automation Toggle', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    clearSuperAdminApiCache();
    window.localStorage.clear();
  });

  it('displays pending plan change requests with quota conflicts and approves with override confirmation', async () => {
    const user = userEvent.setup();

    vi.spyOn(superAdminApi, 'listSubscriptions').mockResolvedValue({ subscriptions: [] });
    vi.spyOn(superAdminApi, 'listCheckoutSessions').mockResolvedValue({ sessions: [] });
    vi.spyOn(superAdminApi, 'listTenants').mockResolvedValue({ tenants: [] });
    vi.spyOn(superAdminApi, 'listPlans').mockResolvedValue({ plans: [] });
    vi.spyOn(superAdminApi, 'listPlanChangeRequests').mockResolvedValue({
      requests: [
        {
          id: 'pcr-1',
          request_number: 'PCR-2026-0007',
          tenant_id: 't-1',
          current_plan_id: 'plan-big',
          requested_plan_id: 'plan-small',
          billing_cycle: 'monthly',
          change_type: 'downgrade',
          approval_mode: 'admin_review',
          status: 'pending',
          quota_conflicts: [{ metric: 'branches', current: 3, target_limit: 1 }],
          custom_price_override: null,
          tenant_notes: 'تخفيض مؤقت',
          admin_notes: null,
          rejection_reason: null,
          platform_invoice_id: null,
          reviewed_at: null,
          completed_at: null,
          created_at: '2026-12-27T18:00:00Z',
          tenant: { id: 't-1', name: 'شركة أفق للتجارة', slug: 'ofoq-trading', status: 'active', currency: 'SAR' },
          current_plan: { id: 'plan-big', code: 'big', name_ar: 'الباقة الكبيرة', name_en: 'Big', price_monthly: '500', price_yearly: '5000', currency: 'SAR' },
          requested_plan: { id: 'plan-small', code: 'small', name_ar: 'الباقة الصغيرة', name_en: 'Small', price_monthly: '150', price_yearly: '1500', currency: 'SAR' },
          platform_invoice: null,
        },
      ],
      summary: { pending_count: 1, awaiting_payment_count: 0, completed_count: 0 },
    });

    const approveSpy = vi.spyOn(superAdminApi, 'approvePlanChangeRequest').mockResolvedValue({
      request: {
        id: 'pcr-1',
        request_number: 'PCR-2026-0007',
        tenant_id: 't-1',
        current_plan_id: 'plan-big',
        requested_plan_id: 'plan-small',
        billing_cycle: 'monthly',
        change_type: 'downgrade',
        approval_mode: 'admin_review',
        status: 'approved_awaiting_payment',
        quota_conflicts: [],
        custom_price_override: null,
        tenant_notes: null,
        admin_notes: null,
        rejection_reason: null,
        platform_invoice_id: 'inv-9',
        reviewed_at: '2026-12-27T19:00:00Z',
        completed_at: null,
        created_at: '2026-12-27T18:00:00Z',
      },
      invoice: {
        id: 'inv-9',
        invoice_number: 'PINV-2026-0099',
        tenant_id: 't-1',
        subscription_id: null,
        plan_id: 'plan-small',
        status: 'issued',
        issue_date: '2026-12-27',
        due_date: '2027-01-10',
        paid_at: null,
        currency: 'SAR',
        subtotal: '150.0000',
        tax_rate: '15.0000',
        tax_amount: '22.5000',
        total: '172.5000',
        recipient_email: 'owner@ofoq.local',
        payment_gateway_code: null,
        payment_reference: null,
        line_items: [],
        notes_ar: null,
        notes_en: null,
        zatca_qr_tlv: null,
        last_emailed_at: null,
        created_at: '2026-12-27T19:00:00Z',
      },
      payment_url: 'http://localhost:5175/billing/pay/inv-9?tenant=ofoq-trading',
    });

    render(
      <AccountingUiProvider defaultDirection="rtl" defaultThemeMode="light" disableToaster>
        <MemoryRouter initialEntries={['/subscriptions?tab=plan_changes']}>
          <SubscriptionsPage />
        </MemoryRouter>
      </AccountingUiProvider>
    );

    const approveBtn = await screen.findByTestId('approve-pcr-PCR-2026-0007');
    await user.click(approveBtn);

    const forceCard = await screen.findByTestId('pcr-force-conflicts-switch');
    const forceSwitch = forceCard.querySelector('button[role="switch"]') as HTMLElement;
    await user.click(forceSwitch);

    await user.click(screen.getByTestId('confirm-approve-pcr-btn'));

    await waitFor(() => {
      expect(approveSpy).toHaveBeenCalledWith(
        'pcr-1',
        expect.objectContaining({ force_with_quota_conflicts: true })
      );
    });
  });

  it('sends invoice payment reminders and toggles global allow_self_serve_upgrades in BillingInvoicesPage', async () => {
    const user = userEvent.setup();

    vi.spyOn(superAdminApi, 'listTenants').mockResolvedValue({ tenants: [] });
    vi.spyOn(superAdminApi, 'listPlans').mockResolvedValue({ plans: [] });
    vi.spyOn(superAdminApi, 'listInvoices').mockResolvedValue({
      invoices: [
        {
          id: 'inv-open-1',
          invoice_number: 'PINV-2026-0055',
          tenant_id: 't-1',
          subscription_id: null,
          plan_id: null,
          status: 'overdue',
          issue_date: '2026-12-01',
          due_date: '2026-12-15',
          paid_at: null,
          currency: 'SAR',
          subtotal: '300.0000',
          tax_rate: '15.0000',
          tax_amount: '45.0000',
          total: '345.0000',
          recipient_email: 'owner@ofoq.local',
          payment_gateway_code: null,
          payment_reference: null,
          reminder_count: 1,
          line_items: [],
          notes_ar: null,
          notes_en: null,
          zatca_qr_tlv: null,
          last_emailed_at: null,
          created_at: '2026-12-01T10:00:00Z',
          tenant: { id: 't-1', name: 'شركة أفق للتجارة', slug: 'ofoq-trading', status: 'active' },
        },
      ],
      summary: {
        collected_total: '0.0000',
        outstanding_total: '345.0000',
        overdue_total: '345.0000',
        total_count: 1,
        currency: 'SAR',
      },
    });

    const reminderSpy = vi.spyOn(superAdminApi, 'sendInvoiceReminder').mockResolvedValue({
      invoice: {
        id: 'inv-open-1',
        invoice_number: 'PINV-2026-0055',
        tenant_id: 't-1',
        subscription_id: null,
        plan_id: null,
        status: 'overdue',
        issue_date: '2026-12-01',
        due_date: '2026-12-15',
        paid_at: null,
        currency: 'SAR',
        subtotal: '300.0000',
        tax_rate: '15.0000',
        tax_amount: '45.0000',
        total: '345.0000',
        recipient_email: 'owner@ofoq.local',
        payment_gateway_code: null,
        payment_reference: null,
        reminder_count: 2,
        line_items: [],
        notes_ar: null,
        notes_en: null,
        zatca_qr_tlv: null,
        last_emailed_at: null,
        created_at: '2026-12-01T10:00:00Z',
      },
    });

    vi.spyOn(superAdminApi, 'getBillingAutomationSettings').mockResolvedValue({
      config: {
        allow_self_serve_upgrades: true,
        auto_renewal_days_before: 7,
        reminder_schedule_days: [7, 3, 1],
        max_reminders_per_invoice: 5,
        auto_suspend_overdue_days: 0,
      },
    });

    const saveAutomationSpy = vi.spyOn(superAdminApi, 'updateBillingAutomationSettings').mockResolvedValue({
      config: {
        allow_self_serve_upgrades: false,
        auto_renewal_days_before: 7,
        reminder_schedule_days: [7, 3, 1],
        max_reminders_per_invoice: 5,
        auto_suspend_overdue_days: 0,
      },
    });

    render(
      <AccountingUiProvider defaultDirection="rtl" defaultThemeMode="light" disableToaster>
        <MemoryRouter>
          <BillingInvoicesPage />
        </MemoryRouter>
      </AccountingUiProvider>
    );

    const reminderBtn = await screen.findByTestId('send-reminder-PINV-2026-0055');
    await user.click(reminderBtn);

    await waitFor(() => {
      expect(reminderSpy).toHaveBeenCalledWith('inv-open-1');
    });

    // Open Automation Settings Dialog & toggle allow_self_serve_upgrades off
    await user.click(screen.getByTestId('open-billing-automation-btn'));
    const toggleCard = await screen.findByTestId('toggle-self-serve-upgrades');
    const toggleSwitch = toggleCard.querySelector('button[role="switch"]') as HTMLElement;
    await user.click(toggleSwitch);
    await user.click(screen.getByTestId('save-billing-automation-btn'));

    await waitFor(() => {
      expect(saveAutomationSpy).toHaveBeenCalledWith(
        expect.objectContaining({ allow_self_serve_upgrades: false })
      );
    });
  });
});
