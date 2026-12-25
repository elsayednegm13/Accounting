import * as React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AccountingUiProvider } from '@accounting/ui';
import { DocumentChatter } from '../src/components/DocumentChatter';
import { TenantLayout } from '../src/components/TenantLayout';
import { TenantAuthProvider } from '../src/context/TenantAuthContext';
import { tenantApi, type TenantBootstrap } from '../src/lib/api';
import { extractSubdomainSlug } from '../src/lib/tenant';
import { ChatPage } from '../src/pages/ChatPage';

function makeBootstrap(overrides?: Partial<TenantBootstrap>): TenantBootstrap {
  return {
    tenant: {
      id: '11111111-1111-1111-1111-111111111111',
      name: 'شركة أفق للتجارة',
      slug: 'ofoq-trading',
      status: 'active',
      locale: 'ar',
      currency: 'SAR',
      timezone: 'Asia/Riyadh',
      settings: { vat_number: '310123456700003', hijri_enabled: true },
      features: {
        accounting_core: true,
        internal_chat: true,
        pos_retail: true,
      },
      branding: {
        primary_color: '#1D4ED8',
        accent_color: '#0F766E',
      },
      plan: {
        id: '22222222-2222-2222-2222-222222222222',
        code: 'business-pos',
        name_ar: 'باقة الأعمال',
        name_en: 'Business POS',
      },
    },
    quotas: {
      limits: { max_users: 15, max_branches: 3, max_registers: 6, max_storage_mb: 10240 },
      usage: { users: 2, branches: 1, storage_bytes: 0, storage_mb: '0.00' },
    },
    user: {
      id: '33333333-3333-3333-3333-333333333333',
      name: 'أحمد المدير',
      email: 'owner@ofoq.local',
      locale: 'ar',
      roles: [{ id: 'role-1', code: 'owner', name_ar: 'مالك', name_en: 'Owner' }],
      permissions: [
        'company.settings.view',
        'company.settings.manage',
        'branches.view',
        'users.view',
        'chat.access',
        'files.upload',
      ],
    },
    unread_notifications_count: 2,
    ...overrides,
  };
}

describe('Tenant Hub Portal (Phase 4)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    window.localStorage.clear();
  });

  it('extracts valid tenant subdomains while blocking reserved central subdomains', () => {
    expect(extractSubdomainSlug('ofoq-trading.localhost', 'localhost')).toBe('ofoq-trading');
    expect(extractSubdomainSlug('najd-cafe.accounting.sa', 'accounting.sa')).toBe('najd-cafe');
    expect(extractSubdomainSlug('superadmin.localhost', 'localhost')).toBeNull();
    expect(extractSubdomainSlug('api.accounting.sa', 'accounting.sa')).toBeNull();
    expect(extractSubdomainSlug('localhost', 'localhost')).toBeNull();
  });

  it('injects dynamic company brand CSS variables and hides navigation items by RBAC permissions & feature flags', async () => {
    const restrictedBootstrap = makeBootstrap();
    restrictedBootstrap.tenant.features.internal_chat = false;
    restrictedBootstrap.user.permissions = ['branches.view']; // No settings, no team, no chat

    render(
      <AccountingUiProvider defaultDirection="rtl" defaultThemeMode="light" disableToaster>
        <TenantAuthProvider initialBootstrap={restrictedBootstrap}>
          <MemoryRouter initialEntries={['/']}>
            <Routes>
              <Route element={<TenantLayout />}>
                <Route path="/" element={<div>Home</div>} />
              </Route>
            </Routes>
          </MemoryRouter>
        </TenantAuthProvider>
      </AccountingUiProvider>
    );

    await waitFor(() => {
      expect(document.documentElement.style.getPropertyValue('--brand-primary').toLowerCase()).toBe(
        '#1d4ed8'
      );
    });

    // Branches & Support are visible; Chat (feature off) & Settings/Team (no permission) are hidden
    expect(screen.getByText('الفروع')).toBeInTheDocument();
    expect(screen.getByText('الدعم الفني')).toBeInTheDocument();
    expect(screen.queryByText('التواصل الداخلي')).not.toBeInTheDocument();
    expect(screen.queryByText('الهوية والإعدادات')).not.toBeInTheDocument();
    expect(screen.queryByText('الموظفون والأدوار')).not.toBeInTheDocument();
    expect(screen.getByTestId('unread-notifications-badge')).toHaveTextContent('2');
  });

  it('supports internal chat sending, click reply, Swipe-to-Reply pointer gesture, emoji reaction toggle, and #TKT mention badges', async () => {
    const user = userEvent.setup();
    const bootstrap = makeBootstrap();

    const initialMsg = {
      id: 'msg-1',
      channel_id: 'chan-1',
      sender_id: 'colleague-99',
      sender: { id: 'colleague-99', name: 'خالد المحاسب', email: 'acc@ofoq.local' },
      body: 'يرجى مراجعة التذكرة #TKT-2026-0001 اليوم',
      mentions: [{ type: 'support_ticket', ref: '#TKT-2026-0001' }],
      reactions: [],
      created_at: new Date().toISOString(),
    };

    vi.spyOn(tenantApi, 'listChatChannels').mockResolvedValue({
      channels: [
        {
          id: 'chan-1',
          type: 'group',
          name: 'فريق المحاسبة',
          unread_count: 1,
          members: [
            { user_id: bootstrap.user.id, role: 'admin', name: bootstrap.user.name },
            { user_id: 'colleague-99', role: 'member', name: 'خالد المحاسب' },
          ],
        },
      ],
      colleagues: [{ id: 'colleague-99', name: 'خالد المحاسب', email: 'acc@ofoq.local' }],
    });

    vi.spyOn(tenantApi, 'listChatMessages').mockResolvedValue({
      messages: [initialMsg],
      pagination: { current_page: 1, last_page: 1, total: 1 },
    });

    vi.spyOn(tenantApi, 'markChatChannelRead').mockResolvedValue({ last_read_at: new Date().toISOString() });

    const sendSpy = vi.spyOn(tenantApi, 'sendChatMessage').mockResolvedValue({
      message: {
        id: 'msg-2',
        channel_id: 'chan-1',
        sender_id: bootstrap.user.id,
        sender: { id: bootstrap.user.id, name: bootstrap.user.name, email: bootstrap.user.email },
        reply_to_message_id: 'msg-1',
        reply_to: { id: 'msg-1', body: initialMsg.body, sender_name: 'خالد المحاسب' },
        body: 'تمت المراجعة والاعتماد',
        mentions: [],
        reactions: [],
        created_at: new Date().toISOString(),
      },
    });

    const reactionSpy = vi.spyOn(tenantApi, 'toggleChatReaction').mockResolvedValue({
      action: 'added',
      reactions: [{ emoji: '👍', count: 1, user_ids: [bootstrap.user.id] }],
    });

    render(
      <AccountingUiProvider defaultDirection="rtl" defaultThemeMode="light" disableToaster>
        <TenantAuthProvider initialBootstrap={bootstrap}>
          <MemoryRouter initialEntries={['/chat']}>
            <ChatPage />
          </MemoryRouter>
        </TenantAuthProvider>
      </AccountingUiProvider>
    );

    // #TKT mention badge is rendered as interactive button
    const mentionBadge = await screen.findByTestId('mention-badge-#TKT-2026-0001');
    expect(mentionBadge).toHaveTextContent('#TKT-2026-0001');

    // 1. Trigger Reply via Swipe-to-Reply pointer gesture (>= 48px horizontal swipe)
    const msgBubble = screen.getByTestId('chat-message-msg-1');
    fireEvent.pointerDown(msgBubble, { clientX: 200, clientY: 100 });
    fireEvent.pointerMove(msgBubble, { clientX: 120, clientY: 102 });
    fireEvent.pointerUp(msgBubble, { clientX: 120, clientY: 102 });

    expect(await screen.findByTestId('reply-preview-banner')).toHaveTextContent('خالد المحاسب');

    // Cancel reply and trigger via explicit Reply button click
    await user.click(screen.getByRole('button', { name: 'إلغاء الرد' }));
    expect(screen.queryByTestId('reply-preview-banner')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'رد على الرسالة' }));
    expect(await screen.findByTestId('reply-preview-banner')).toBeInTheDocument();

    // 2. Send reply message
    const input = screen.getByLabelText('رسالة الشات');
    await user.type(input, 'تمت المراجعة والاعتماد');
    await user.click(screen.getByRole('button', { name: /إرسال/ }));

    await waitFor(() => {
      expect(sendSpy).toHaveBeenCalledWith('chan-1', {
        body: 'تمت المراجعة والاعتماد',
        reply_to_message_id: 'msg-1',
        attachment_file_id: null,
      });
    });
    expect(await screen.findByText('تمت المراجعة والاعتماد')).toBeInTheDocument();

    // 3. Toggle Emoji Reaction
    await user.click(screen.getAllByRole('button', { name: 'تفاعل بإيموجي' })[0]!);
    await user.click(screen.getByRole('button', { name: 'React 👍' }));

    await waitFor(() => {
      expect(reactionSpy).toHaveBeenCalledWith('msg-1', '👍');
    });
    expect(await screen.findByTestId('reaction-pill-msg-1-👍')).toHaveTextContent('👍1');
  });

  it('renders DocumentChatter entries and posts a new internal note', async () => {
    const user = userEvent.setup();

    vi.spyOn(tenantApi, 'listChatter').mockResolvedValue({
      entries: [
        {
          id: 'chatter-1',
          entity_type: 'branch',
          entity_id: 'branch-1',
          entry_type: 'system_log',
          body: 'تم إنشاء الفرع الرئيسي',
          author: { id: 'u1', name: 'أحمد المدير', email: 'owner@ofoq.local' },
          meta: {},
          created_at: new Date().toISOString(),
        },
      ],
    });

    const addSpy = vi.spyOn(tenantApi, 'addChatterEntry').mockResolvedValue({
      entry: {
        id: 'chatter-2',
        entity_type: 'branch',
        entity_id: 'branch-1',
        entry_type: 'note',
        body: 'تم تجديد عقد الإيجار لعام 2027',
        author: { id: 'u1', name: 'أحمد المدير', email: 'owner@ofoq.local' },
        meta: {},
        created_at: new Date().toISOString(),
      },
    });

    render(
      <AccountingUiProvider defaultDirection="rtl" defaultThemeMode="light" disableToaster>
        <DocumentChatter entityType="branch" entityId="branch-1" />
      </AccountingUiProvider>
    );

    expect(await screen.findByText('تم إنشاء الفرع الرئيسي')).toBeInTheDocument();

    const textarea = screen.getByLabelText('نص ملاحظة السجل');
    await user.type(textarea, 'تم تجديد عقد الإيجار لعام 2027');
    await user.click(screen.getByRole('button', { name: /إضافة ملاحظة/ }));

    await waitFor(() => {
      expect(addSpy).toHaveBeenCalledWith('branch', 'branch-1', {
        body: 'تم تجديد عقد الإيجار لعام 2027',
        entry_type: 'note',
        attachment_file_id: null,
      });
    });

    expect(await screen.findByText('تم تجديد عقد الإيجار لعام 2027')).toBeInTheDocument();
  });
});
