import * as React from 'react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AccountingUiProvider } from '@accounting/ui';
import { SuperAdminLayout } from '../src/components/SuperAdminLayout';
import { AuthProvider } from '../src/context/AuthContext';
import { setSuperAdminToken } from '../src/lib/api';
import { BillingInvoicesPage } from '../src/pages/BillingInvoicesPage';
import { IntegrationsPage } from '../src/pages/IntegrationsPage';
import { LeadsInboxPage } from '../src/pages/LeadsInboxPage';

beforeEach(() => {
  window.localStorage.clear();
  setSuperAdminToken('sa-phase11-token');
});

afterEach(() => {
  vi.restoreAllMocks();
});

function jsonOk(data: unknown, status = 200): Response {
  return new Response(JSON.stringify({ success: true, message: 'OK', data, errors: null }), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

describe('Phase 11 — Super Admin Commercial Hub UI', () => {
  it('renders BillingInvoicesPage KPIs, calculates 15% VAT live, and opens invoice XL preview', async () => {
    const user = userEvent.setup();

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';

      if (url.includes('/super-admin/invoices') && method === 'POST') {
        return jsonOk(
          {
            invoice: {
              id: 'inv-2',
              invoice_number: 'PINV-2026-0002',
              tenant_id: 'ten-1',
              subscription_id: null,
              plan_id: 'plan-1',
              status: 'issued',
              issue_date: '2026-12-26',
              due_date: '2027-01-09',
              paid_at: null,
              currency: 'SAR',
              subtotal: '500.0000',
              tax_rate: '15.0000',
              tax_amount: '75.0000',
              total: '575.0000',
              recipient_email: 'owner@ofoq.local',
              payment_gateway_code: null,
              payment_reference: null,
              line_items: [
                {
                  description_ar: 'اشتراك باقة الأعمال',
                  description_en: 'Business Plan',
                  quantity: '1.0000',
                  unit_price: '500.0000',
                  total: '500.0000',
                },
              ],
              notes_ar: 'شكراً لاشتراككم',
              notes_en: 'Thank you',
              zatca_qr_tlv: null,
              last_emailed_at: '2026-12-26T18:00:00Z',
              created_at: '2026-12-26T18:00:00Z',
              tenant: { id: 'ten-1', name: 'شركة أفق للتجارة', slug: 'ofoq-trading', status: 'active' },
            },
          },
          201
        );
      }

      if (url.includes('/super-admin/invoices')) {
        return jsonOk({
          invoices: [
            {
              id: 'inv-1',
              invoice_number: 'PINV-2026-0001',
              tenant_id: 'ten-1',
              subscription_id: null,
              plan_id: 'plan-1',
              status: 'paid',
              issue_date: '2026-12-20',
              due_date: '2027-01-03',
              paid_at: '2026-12-20T12:00:00Z',
              currency: 'SAR',
              subtotal: '1000.0000',
              tax_rate: '15.0000',
              tax_amount: '150.0000',
              total: '1150.0000',
              recipient_email: 'owner@ofoq.local',
              payment_gateway_code: 'bank_transfer',
              payment_reference: 'TRX-01',
              line_items: [],
              notes_ar: null,
              notes_en: null,
              zatca_qr_tlv: null,
              last_emailed_at: null,
              created_at: '2026-12-20T12:00:00Z',
              tenant: { id: 'ten-1', name: 'شركة أفق للتجارة', slug: 'ofoq-trading', status: 'active' },
            },
          ],
          summary: {
            collected_total: '1150.0000',
            outstanding_total: '0.0000',
            overdue_total: '0.0000',
            total_count: 1,
            currency: 'SAR',
          },
        });
      }

      if (url.includes('/super-admin/tenants')) {
        return jsonOk({
          tenants: [
            { id: 'ten-1', name: 'شركة أفق للتجارة', slug: 'ofoq-trading', status: 'active', plan_id: 'plan-1', currency: 'SAR' },
          ],
        });
      }

      return jsonOk({
        plans: [
          {
            id: 'plan-1',
            code: 'biz',
            name_ar: 'باقة الأعمال',
            name_en: 'Business Plan',
            price_monthly: '500.0000',
            price_yearly: '5000.0000',
            currency: 'SAR',
          },
        ],
      });
    });

    render(
      <AccountingUiProvider defaultDirection="rtl" defaultThemeMode="light" disableToaster>
        <BillingInvoicesPage />
      </AccountingUiProvider>
    );

    expect(await screen.findByText('PINV-2026-0001')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /إصدار فاتورة جديدة لشركة/i }));
    // Live VAT math on default 500 SAR plan -> 575.00 SAR
    expect(await screen.findByText(/575\.00/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^إصدار الفاتورة$/i }));
    expect((await screen.findAllByText('PINV-2026-0002')).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByRole('button', { name: /تحميل ملف الطباعة/i })).toBeInTheDocument();
  });

  it('renders Payment Gateways and Resend Mail Control Center with instant test email', async () => {
    const user = userEvent.setup();

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';

      if (url.includes('/super-admin/payment-gateways')) {
        return jsonOk({
          gateways: [
            {
              id: 'gw-1',
              code: 'moyasar',
              name_ar: 'مُيسّر (مدى / Apple Pay)',
              name_en: 'Moyasar',
              description_ar: 'بوابة الدفع السعودية',
              description_en: 'Saudi payment gateway',
              is_enabled: true,
              is_default: true,
              mode: 'sandbox',
              supported_currencies: ['SAR'],
              public_config: { publishable_key: 'pk_test_123' },
              has_secret_key: true,
              secret_key_preview: 'sk_t****9999',
              has_webhook_secret: false,
              webhook_secret_preview: null,
              sort_order: 1,
              updated_at: null,
            },
          ],
        });
      }

      if (url.includes('/super-admin/integrations/mail/test') && method === 'POST') {
        return jsonOk({
          config: {
            id: 'mc-1',
            driver: 'resend',
            is_active: true,
            from_name: 'منصة المحاسبة',
            from_email: 'billing@accounting.local',
            reply_to_email: null,
            domain_name: 'accounting.local',
            domain_verified: true,
            has_api_key: true,
            api_key_preview: 're_****1234',
            last_tested_at: '2026-12-26T18:15:00Z',
            last_test_status: 'success',
            last_test_message: 'Delivered via resend',
          },
          log: {
            id: 'log-1',
            tenant_id: null,
            recipient_email: 'check@company.local',
            subject: 'رسالة اختبار لخدمة البريد الإلكتروني',
            template_key: 'platform_test',
            provider: 'resend',
            status: 'sent',
            created_at: '2026-12-26T18:15:00Z',
          },
        });
      }

      if (url.includes('/super-admin/integrations/mail/logs')) {
        return jsonOk({ logs: [] });
      }

      return jsonOk({
        config: {
          id: 'mc-1',
          driver: 'resend',
          is_active: true,
          from_name: 'منصة المحاسبة',
          from_email: 'billing@accounting.local',
          reply_to_email: null,
          domain_name: 'accounting.local',
          domain_verified: true,
          has_api_key: true,
          api_key_preview: 're_****1234',
          last_tested_at: null,
          last_test_status: null,
          last_test_message: null,
        },
      });
    });

    render(
      <AccountingUiProvider defaultDirection="rtl" defaultThemeMode="light" disableToaster>
        <IntegrationsPage />
      </AccountingUiProvider>
    );

    expect(await screen.findByText('مُيسّر (مدى / Apple Pay)')).toBeInTheDocument();
    expect(screen.getByText('مفاتيح مشفّرة')).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: /خدمة البريد الإلكتروني/i }));
    const testEmailInput = await screen.findByLabelText(/البريد المستلم للاختبار/i);
    await user.type(testEmailInput, 'check@company.local');
    await user.click(screen.getByRole('button', { name: /إرسال رسالة اختبار الآن/i }));

    expect(await screen.findByText('check@company.local')).toBeInTheDocument();
  });

  it('renders LeadsInboxPage and SuperAdminLayout notifications bell with unread mark-all-read flow', async () => {
    const user = userEvent.setup();

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = String(input);
      const method = init?.method ?? 'GET';

      if (url.includes('/super-admin/auth/me')) {
        return jsonOk({
          super_admin: {
            id: 'sa-1',
            name: 'المشرف العام',
            email: 'superadmin@accounting.local',
            is_active: true,
            last_login_at: null,
          },
        });
      }
      if (url.includes('/super-admin/notifications/read-all') && method === 'POST') {
        return jsonOk({ marked_count: 1 });
      }
      if (url.includes('/super-admin/notifications')) {
        return jsonOk({
          unread_count: 1,
          notifications: [
            {
              id: 'n-1',
              type: 'new_lead',
              title_ar: 'طلب عرض سعر جديد من مجموعة الرياض',
              title_en: 'New Quote Request',
              body_ar: '6 فروع على باقة المطاعم',
              body_en: '6 branches on F&B plan',
              action_url: '/leads',
              data: {},
              read_at: null,
              created_at: '2026-12-26T18:00:00Z',
            },
          ],
        });
      }
      if (url.includes('/super-admin/leads')) {
        return jsonOk({
          leads: [
            {
              id: 'lead-1',
              lead_number: 'LEAD-2026-0001',
              inquiry_type: 'quote_request',
              name: 'سلطان الدوسري',
              email: 'sultan@riyadh.local',
              phone: '+966554443322',
              company_name: 'مجموعة الرياض',
              employees_count: '25-50',
              branches_count: 6,
              interested_plan_id: null,
              subject: 'عرض سعر لربط 6 فروع',
              message: 'نرغب في عرض سعر سنوي.',
              status: 'new',
              internal_notes: null,
              last_replied_at: null,
              created_at: '2026-12-26T18:00:00Z',
            },
          ],
        });
      }
      if (url.includes('/super-admin/contact-form-config')) {
        return jsonOk({
          config: {
            show_company_field: true,
            show_phone_field: true,
            show_branches_field: true,
            show_employees_field: true,
            show_plan_selector: true,
            notification_email: 'sales@accounting.local',
            auto_reply_ar: 'شكراً لتواصلك معنا',
            auto_reply_en: 'Thank you',
          },
        });
      }
      return jsonOk({ plans: [] });
    });

    render(
      <AccountingUiProvider defaultDirection="rtl" defaultThemeMode="light" disableToaster>
        <AuthProvider>
          <MemoryRouter initialEntries={['/leads']}>
            <Routes>
              <Route element={<SuperAdminLayout />}>
                <Route path="/leads" element={<LeadsInboxPage />} />
              </Route>
            </Routes>
          </MemoryRouter>
        </AuthProvider>
      </AccountingUiProvider>
    );

    expect(await screen.findByText('LEAD-2026-0001')).toBeInTheDocument();
    expect(await screen.findByTestId('sa-unread-badge')).toHaveTextContent('1');

    // Open notification bell & mark all read
    await user.click(screen.getByRole('button', { name: /إشعارات المنصة/i }));
    expect(await screen.findByText('طلب عرض سعر جديد من مجموعة الرياض')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /تمت القراءة للكل/i }));
    await waitFor(() => {
      expect(screen.queryByTestId('sa-unread-badge')).not.toBeInTheDocument();
    });
  });
});
