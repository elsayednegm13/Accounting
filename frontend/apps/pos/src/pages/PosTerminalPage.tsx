import * as React from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ArrowLeftRight,
  ChefHat,
  Clock,
  CreditCard,
  Globe,
  Minus,
  Moon,
  Package,
  PauseCircle,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  ShoppingCart,
  Sparkles,
  Sun,
  Trash2,
  UtensilsCrossed,
  Wifi,
  WifiOff,
  FileBarChart2,
} from 'lucide-react';
import { calculateDocumentTotals, formatHumanDate, toDecimal } from '@accounting/shared';
import {
  Badge,
  BrandMark,
  Button,
  Dialog,
  DialogBody,
  DialogContent,
  DialogHeader,
  DialogTitle,
  FinancialAmount,
  Input,
  SmartCombobox,
  cn,
  notify,
  useAccountingUi,
} from '@accounting/ui';
import { CashMovementModal } from '../components/CashMovementModal';
import { CheckoutModal } from '../components/CheckoutModal';
import { ManagerPinModal } from '../components/ManagerPinModal';
import { ModifiersModal } from '../components/ModifiersModal';
import { RefundModal } from '../components/RefundModal';
import { ShiftReportModal } from '../components/ShiftReportModal';
import { ThermalReceiptPrint } from '../components/ThermalReceiptPrint';
import { usePosAuth } from '../context/PosAuthContext';
import { useBarcodeScanner } from '../hooks/useBarcodeScanner';
import {
  asGccCurrency,
  type PosCategoryDto,
  type PosContactDto,
  type PosCounterAccountDto,
  type PosDiningAreaDto,
  type PosItemDto,
  type PosModifierOptionDto,
  type PosOrderPaymentPayload,
  type PosTableDto,
} from '../lib/api';
import {
  getKvState,
  getPosDb,
  type LocalHeldOrderRecord,
  type LocalReceiptRecord,
} from '../offline/posDb';
import { createOrderOfflineOrOnline, generateUuid } from '../offline/syncEngine';

interface CartLine {
  uid: string;
  item: PosItemDto;
  quantity: number;
  modifiers: PosModifierOptionDto[];
  discountPercent: string;
  note: string;
}

export function PosTerminalPage(): React.JSX.Element {
  const navigate = useNavigate();
  const { direction, toggleDirection, resolvedTheme, setThemeMode } = useAccountingUi();
  const isAr = direction === 'rtl';
  const locale = isAr ? 'ar-SA' : 'en-US';

  const {
    tenantSlug,
    bootstrap,
    activeRegister,
    openSession,
    isOnline,
    pendingCount,
    syncing,
    hasFeature,
    setOpenSessionState,
    refreshPendingCount,
    runSyncNow,
  } = usePosAuth();

  const currency = asGccCurrency(bootstrap?.tenant.currency);
  const fnbEnabled = hasFeature('pos_fnb');

  // Offline-first catalog state hydrated from Dexie IndexedDB
  const [items, setItems] = React.useState<PosItemDto[]>([]);
  const [categories, setCategories] = React.useState<PosCategoryDto[]>([]);
  const [contacts, setContacts] = React.useState<PosContactDto[]>([]);
  const [diningAreas, setDiningAreas] = React.useState<PosDiningAreaDto[]>([]);
  const [tables, setTables] = React.useState<PosTableDto[]>([]);
  const [heldOrders, setHeldOrders] = React.useState<LocalHeldOrderRecord[]>([]);
  const [counterAccounts, setCounterAccounts] = React.useState<PosCounterAccountDto[]>([]);

  // Search & Filter
  const [search, setSearch] = React.useState('');
  const [selectedCategoryId, setSelectedCategoryId] = React.useState<string>('all');

  // Active Cart State
  const [cart, setCart] = React.useState<CartLine[]>([]);
  const [contactId, setContactId] = React.useState<string>('');
  const [serviceType, setServiceType] = React.useState<'counter' | 'dine_in' | 'takeaway' | 'delivery'>(
    fnbEnabled ? 'dine_in' : 'counter'
  );
  const [selectedTable, setSelectedTable] = React.useState<PosTableDto | null>(null);
  const [approvedManagerPin, setApprovedManagerPin] = React.useState<string | undefined>(undefined);

  // Modals
  const [modifierItem, setModifierItem] = React.useState<PosItemDto | null>(null);
  const [checkoutOpen, setCheckoutOpen] = React.useState(false);
  const [pinModalOpen, setPinModalOpen] = React.useState(false);
  const [tablesModalOpen, setTablesModalOpen] = React.useState(false);
  const [heldModalOpen, setHeldModalOpen] = React.useState(false);
  const [shiftModalOpen, setShiftModalOpen] = React.useState(false);
  const [cashMovementOpen, setCashMovementOpen] = React.useState(false);
  const [refundModalOpen, setRefundModalOpen] = React.useState(false);
  const [activeReceipt, setActiveReceipt] = React.useState<LocalReceiptRecord | null>(null);
  const [receiptOpen, setReceiptOpen] = React.useState(false);
  const [submittingSale, setSubmittingSale] = React.useState(false);

  const loadFromIndexedDb = React.useCallback(async () => {
    const db = getPosDb(tenantSlug);
    const [dbItems, dbCats, dbContacts, dbAreas, dbTables, dbHeld, dbCounterAccounts] = await Promise.all([
      db.items.toArray(),
      db.categories.orderBy('sort_order').toArray(),
      db.contacts.toArray(),
      db.diningAreas.orderBy('sort_order').toArray(),
      db.diningTables.toArray(),
      db.heldOrders.toArray(),
      getKvState<PosCounterAccountDto[]>(db, 'counter_accounts'),
    ]);
    setItems(dbItems);
    setCategories(dbCats);
    setContacts(dbContacts);
    setDiningAreas(dbAreas);
    setTables(dbTables);
    setHeldOrders(dbHeld);
    setCounterAccounts(dbCounterAccounts ?? []);

    const walkIn = dbContacts.find((c) => c.is_walk_in) ?? dbContacts[0];
    if (walkIn) {
      setContactId((prev) => prev || walkIn.id);
    }
  }, [tenantSlug]);

  React.useEffect(() => {
    void loadFromIndexedDb();
  }, [loadFromIndexedDb]);

  const addItemDirect = React.useCallback(
    (item: PosItemDto, modifiers: PosModifierOptionDto[] = [], note = ''): void => {
      setCart((prev) => {
        const modKey = modifiers.map((m) => m.id).sort().join(',');
        const existingIdx = prev.findIndex(
          (l) => l.item.id === item.id && l.modifiers.map((m) => m.id).sort().join(',') === modKey && l.note === note
        );
        if (existingIdx >= 0) {
          return prev.map((l, i) => (i === existingIdx ? { ...l, quantity: l.quantity + 1 } : l));
        }
        return [
          ...prev,
          {
            uid: `cart-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            item,
            quantity: 1,
            modifiers,
            discountPercent: '0',
            note,
          },
        ];
      });
    },
    []
  );

  const handleSelectItem = React.useCallback(
    (item: PosItemDto): void => {
      if ((item.modifier_groups?.length ?? 0) > 0) {
        setModifierItem(item);
      } else {
        addItemDirect(item);
      }
    },
    [addItemDirect]
  );

  // Keyboard-Wedge Barcode Scanner listener
  const handleBarcodeScan = React.useCallback(
    (barcode: string): void => {
      const clean = barcode.trim().toLowerCase();
      const match = items.find(
        (i) => i.barcode?.toLowerCase() === clean || i.sku.toLowerCase() === clean
      );
      if (match) {
        handleSelectItem(match);
        notify.success(isAr ? `تمت إضافة: ${match.name_ar}` : `Scanned: ${match.name_en}`);
      } else {
        notify.warning(isAr ? `الباركود غير موجود: ${barcode}` : `Unknown barcode: ${barcode}`);
      }
    },
    [handleSelectItem, isAr, items]
  );

  useBarcodeScanner(
    handleBarcodeScan,
    !checkoutOpen && !pinModalOpen && !shiftModalOpen && !cashMovementOpen && !refundModalOpen && !modifierItem
  );

  // Live exact decimal.js cart calculation
  const cartTotals = React.useMemo(() => {
    return calculateDocumentTotals(
      cart.map((line) => {
        const modDelta = line.modifiers.reduce(
          (acc, m) => acc.plus(toDecimal(m.price_delta || '0')),
          toDecimal(0)
        );
        const effPrice = toDecimal(line.item.sale_price || '0').plus(modDelta).toFixed(4);
        const pct = toDecimal(line.discountPercent || '0');
        return {
          quantity: String(line.quantity),
          unitPrice: effPrice,
          discountType: pct.gt(0) ? 'percentage' : 'none',
          discountValue: pct.toFixed(4),
          taxRate: line.item.tax_rate?.rate ?? '15.0000',
          taxInclusive: line.item.tax_inclusive,
        };
      })
    );
  }, [cart]);

  const maxCashierDiscount = Number(activeRegister?.max_cashier_discount_percent ?? 5);
  const discountNeedsPin = React.useMemo(
    () => cart.some((line) => Number(line.discountPercent || 0) > maxCashierDiscount),
    [cart, maxCashierDiscount]
  );

  const handleOpenCheckout = (): void => {
    if (cart.length === 0) return;
    if (discountNeedsPin && !approvedManagerPin) {
      setPinModalOpen(true);
      return;
    }
    setCheckoutOpen(true);
  };

  const handleCompleteSale = async (payments: PosOrderPaymentPayload[]): Promise<void> => {
    if (!activeRegister || !openSession || cart.length === 0) return;
    setSubmittingSale(true);
    try {
      const outcome = await createOrderOfflineOrOnline({
        tenantSlug,
        sessionId: openSession.id,
        register: activeRegister,
        contactId: contactId || null,
        serviceType,
        tableId: selectedTable?.id ?? null,
        tableLabel: selectedTable ? `${selectedTable.code} — ${selectedTable.name_ar}` : null,
        managerPin: approvedManagerPin,
        lines: cart.map((line) => ({
          item_id: line.item.id,
          item_name: isAr ? line.item.name_ar : line.item.name_en,
          barcode: line.item.barcode ?? null,
          quantity: String(line.quantity),
          unit_price: line.item.sale_price,
          modifier_ids: line.modifiers.map((m) => m.id),
          modifiers: line.modifiers.map((m) => ({
            id: m.id,
            name_ar: m.name_ar,
            name_en: m.name_en,
            price_delta: m.price_delta,
          })),
          discount_type: Number(line.discountPercent) > 0 ? 'percent' : 'none',
          discount_value: line.discountPercent || '0',
          tax_rate_id: line.item.tax_rate_id ?? null,
          tax_rate: line.item.tax_rate?.rate ?? '15.0000',
          tax_inclusive: line.item.tax_inclusive,
          kitchen_station: line.item.kitchen_station ?? 'main',
          notes: line.note || undefined,
        })),
        payments,
      });

      setCart([]);
      setSelectedTable(null);
      setApprovedManagerPin(undefined);
      setCheckoutOpen(false);
      setActiveReceipt(outcome.receipt);
      setReceiptOpen(true);
      await refreshPendingCount();

      notify.success(
        outcome.offline
          ? isAr
            ? `تم حفظ الفاتورة محلياً دون اتصال (${outcome.receipt.receiptNumber}) وتوليد رمز التحقق الضريبي`
            : `Order saved offline (${outcome.receipt.receiptNumber}) with local tax code`
          : isAr
            ? `تمت الفاتورة بنجاح (${outcome.receipt.receiptNumber})`
            : `Sale completed (${outcome.receipt.receiptNumber})`
      );
    } catch (err) {
      notify.error(err instanceof Error ? err.message : 'Checkout failed');
    } finally {
      setSubmittingSale(false);
    }
  };

  const handleHoldCart = async (): Promise<void> => {
    if (cart.length === 0) return;
    const db = getPosDb(tenantSlug);
    const held: LocalHeldOrderRecord = {
      id: generateUuid(),
      label: selectedTable ? `${selectedTable.code} — ${selectedTable.name_ar}` : isAr ? `طلب معلّق #${heldOrders.length + 1}` : `Held Order #${heldOrders.length + 1}`,
      contactId: contactId || null,
      serviceType,
      tableId: selectedTable?.id ?? null,
      lines: cart.map((line) => ({
        item_id: line.item.id,
        item_name: line.item.name_ar,
        quantity: String(line.quantity),
        unit_price: line.item.sale_price,
        modifier_ids: line.modifiers.map((m) => m.id),
        modifiers: line.modifiers.map((m) => ({
          id: m.id,
          name_ar: m.name_ar,
          name_en: m.name_en,
          price_delta: m.price_delta,
        })),
        discount_type: Number(line.discountPercent) > 0 ? 'percent' : 'none',
        discount_value: line.discountPercent || '0',
        tax_rate: line.item.tax_rate?.rate ?? '15.0000',
        tax_inclusive: line.item.tax_inclusive,
        notes: line.note || undefined,
      })),
      total: cartTotals.total,
      createdAt: new Date().toISOString(),
    };
    await db.heldOrders.put(held);
    setHeldOrders((prev) => [held, ...prev]);
    setCart([]);
    setSelectedTable(null);
    notify.info(isAr ? 'تم تعليق الفاتورة مؤقتاً' : 'Order put on hold');
  };

  const handleResumeHeld = async (held: LocalHeldOrderRecord): Promise<void> => {
    const db = getPosDb(tenantSlug);
    const restored: CartLine[] = held.lines.map((l, i) => {
      const foundItem =
        items.find((it) => it.id === l.item_id) ??
        ({
          id: l.item_id ?? `custom-${i}`,
          type: 'product',
          sku: 'HELD',
          name_ar: l.item_name,
          name_en: l.item_name,
          sale_price: l.unit_price,
          cost_price: '0',
          tax_inclusive: Boolean(l.tax_inclusive),
          track_inventory: false,
          current_stock: '0',
        } as PosItemDto);
      return {
        uid: `resume-${Date.now()}-${i}`,
        item: foundItem,
        quantity: Number(l.quantity) || 1,
        modifiers: (l.modifiers ?? []).map((m) => ({
          id: m.id,
          modifier_group_id: '',
          name_ar: m.name_ar,
          name_en: m.name_en,
          price_delta: m.price_delta,
          is_default: false,
        })),
        discountPercent: l.discount_value ?? '0',
        note: l.notes ?? '',
      };
    });
    setCart(restored);
    setServiceType(held.serviceType);
    await db.heldOrders.delete(held.id);
    setHeldOrders((prev) => prev.filter((h) => h.id !== held.id));
    setHeldModalOpen(false);
  };

  const filteredItems = React.useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (selectedCategoryId !== 'all' && item.category_id !== selectedCategoryId) {
        return false;
      }
      if (!q) return true;
      return (
        item.name_ar.toLowerCase().includes(q) ||
        item.name_en.toLowerCase().includes(q) ||
        item.sku.toLowerCase().includes(q) ||
        (item.barcode?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [items, search, selectedCategoryId]);

  const localizedTenantName = React.useMemo(() => {
    const raw = bootstrap?.tenant.name ?? '';
    const settings = (bootstrap?.tenant.settings ?? {}) as Record<string, unknown>;
    const splitParts = raw.includes('|') ? raw.split('|').map((s) => s.trim()) : null;
    if (isAr) {
      return (typeof settings.name_ar === 'string' && settings.name_ar.trim()) || splitParts?.[0] || raw;
    }
    return (typeof settings.name_en === 'string' && settings.name_en.trim()) || splitParts?.[1] || raw;
  }, [bootstrap?.tenant.name, bootstrap?.tenant.settings, isAr]);

  const categoryAccentColors = ['#0F766E', '#0284C7', '#D97706', '#7C3AED', '#059669'];
  const getCategoryAccent = (categoryId?: string | null): string => {
    if (!categoryId) return categoryAccentColors[0]!;
    const idx = categories.findIndex((c) => c.id === categoryId);
    return categoryAccentColors[(idx >= 0 ? idx : 0) % categoryAccentColors.length] ?? '#0F766E';
  };

  if (!activeRegister || !openSession) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[var(--ui-canvas)] p-6">
        <p className="text-sm text-ink-secondary">
          {isAr ? 'يجب اختيار جهاز كاشير وفتح وردية قبل البيع.' : 'Please select a POS register and open a shift first.'}
        </p>
        <Button onClick={() => navigate('/shift')}>{isAr ? 'الانتقال لإدارة الوردية' : 'Go to Shift Setup'}</Button>
      </div>
    );
  }

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-[var(--ui-canvas)] text-ink-primary">
      {/* POS Top Focus Bar */}
      <header className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 bg-[var(--ui-surface)] px-3.5 py-2.5 shadow-[0_1px_2px_rgba(15,23,42,0.04)] dark:border-slate-800">
        <div className="flex items-center gap-2.5 min-w-0">
          <BrandMark variant="pos" size="sm" name={localizedTenantName} />
          <div className="min-w-0 text-start">
            <p className="truncate text-xs font-bold text-ink-primary">
              {localizedTenantName} · {isAr ? activeRegister.name_ar : activeRegister.name_en}
            </p>
            <p className="font-mono text-[11px] text-ink-muted" dir="ltr">
              {openSession.session_number}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {/* Online / Offline Indicator + Pending Queue + Sync Now */}
          <Badge
            data-testid="pos-online-status"
            variant={isOnline ? 'success' : 'warning'}
            className="gap-1"
          >
            {isOnline ? <Wifi className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />}
            <span>{isOnline ? (isAr ? 'متصل' : 'Online') : isAr ? 'غير متصل — العمل دون اتصال' : 'Offline Mode'}</span>
          </Badge>

          {pendingCount > 0 && (
            <Button
              size="sm"
              variant="secondary"
              loading={syncing}
              disabled={!isOnline}
              data-testid="sync-now-btn"
              onClick={() => void runSyncNow()}
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span data-testid="pending-sync-badge" className="tabular-nums">
                {isAr ? `مزامنة (${pendingCount})` : `Sync (${pendingCount})`}
              </span>
            </Button>
          )}

          <Button size="sm" variant="outline" onClick={() => setHeldModalOpen(true)}>
            <PauseCircle className="h-3.5 w-3.5" />
            <span>
              {isAr ? 'المعلقة' : 'Held'} ({heldOrders.length})
            </span>
          </Button>

          <Button size="sm" variant="outline" disabled={!isOnline} onClick={() => setRefundModalOpen(true)}>
            <RotateCcw className="h-3.5 w-3.5" />
            <span>{isAr ? 'مرتجع' : 'Refund'}</span>
          </Button>

          <Button
            size="sm"
            variant="outline"
            disabled={!isOnline}
            data-testid="pos-cash-movement-btn"
            onClick={() => setCashMovementOpen(true)}
          >
            <ArrowLeftRight className="h-3.5 w-3.5" />
            <span>{isAr ? 'إيداع / سحب نقدي' : 'Cash In / Out'}</span>
          </Button>

          <Button
            size="sm"
            variant="outline"
            data-testid="open-shift-report-btn"
            onClick={() => setShiftModalOpen(true)}
          >
            <FileBarChart2 className="h-3.5 w-3.5" />
            <span>{isAr ? 'تقرير الوردية والإغلاق' : 'X / Z Report'}</span>
          </Button>

          {fnbEnabled && (
            <Button size="sm" variant="outline" onClick={() => navigate('/kds')}>
              <ChefHat className="h-3.5 w-3.5" />
              <span>{isAr ? 'شاشة المطبخ' : 'Kitchen Display'}</span>
            </Button>
          )}

          <Button size="sm" variant="ghost" onClick={toggleDirection} aria-label="Toggle direction">
            <Globe className="h-4 w-4" />
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={() => setThemeMode(resolvedTheme === 'dark' ? 'light' : 'dark')}
            aria-label="Toggle theme"
          >
            {resolvedTheme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </Button>
        </div>
      </header>

      {/* Main Split Workspace (CSS Grid 12 cols) */}
      <main className="grid min-h-0 flex-1 grid-cols-1 lg:grid-cols-12">
        {/* Catalog Side (8 cols) */}
        <section className="flex min-h-0 flex-col border-e border-slate-200/80 p-3.5 dark:border-slate-800 lg:col-span-8">
          {/* Search + Barcode Entry (RTL-safe flex startAddon — zero icon-over-text overlap!) */}
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <div className="flex-1 min-w-[200px]">
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && search.trim()) {
                    const exact = items.find(
                      (i) => i.barcode === search.trim() || i.sku.toLowerCase() === search.trim().toLowerCase()
                    );
                    if (exact) {
                      e.preventDefault();
                      handleSelectItem(exact);
                      setSearch('');
                    }
                  }
                }}
                startAddon={<Search className="h-4 w-4 text-ink-muted" />}
                placeholder={isAr ? 'ابحث باسم الصنف أو امسح الباركود...' : 'Search item name or scan barcode...'}
              />
            </div>
          </div>

          {/* Categories Pills */}
          <div className="mb-3 flex shrink-0 gap-2 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setSelectedCategoryId('all')}
              className={cn(
                'shrink-0 rounded-full px-4 py-1.5 text-xs font-bold transition-all cursor-pointer',
                selectedCategoryId === 'all'
                  ? 'bg-brand-primary text-brand-primary-foreground shadow-sm'
                  : 'border border-slate-200/90 bg-[var(--ui-surface)] text-ink-secondary hover:bg-surface-muted dark:border-slate-800'
              )}
            >
              {isAr ? 'الكل' : 'All'} ({items.length})
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategoryId(cat.id)}
                className={cn(
                  'shrink-0 rounded-full px-4 py-1.5 text-xs font-bold transition-all cursor-pointer',
                  selectedCategoryId === cat.id
                    ? 'bg-brand-primary text-brand-primary-foreground shadow-sm'
                    : 'border border-slate-200/90 bg-[var(--ui-surface)] text-ink-secondary hover:bg-surface-muted dark:border-slate-800'
                )}
              >
                {isAr ? cat.name_ar : cat.name_en}
              </button>
            ))}
          </div>

          {/* Visual Retail Product Cards Grid */}
          <div className="min-h-0 flex-1 overflow-y-auto pe-1">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
              {filteredItems.map((item) => {
                const accent = getCategoryAccent(item.category_id);
                const isService = item.type === 'service';
                return (
                  <button
                    key={item.id}
                    type="button"
                    data-testid={`pos-item-card-${item.sku}`}
                    onClick={() => handleSelectItem(item)}
                    className="group relative flex flex-col justify-between overflow-hidden rounded-2xl border border-slate-200/80 bg-[var(--ui-surface)] text-start shadow-[var(--ui-shadow-card)] transition-all duration-150 hover:-translate-y-0.5 hover:border-brand-primary/60 hover:shadow-[var(--ui-shadow-card-hover)] active:scale-[0.98] dark:border-slate-800 cursor-pointer"
                  >
                    {/* Top Category Color Strip */}
                    <span
                      aria-hidden="true"
                      className="block h-1.5 w-full"
                      style={{ backgroundColor: accent }}
                    />

                    <div className="flex flex-1 flex-col justify-between gap-3 p-3.5">
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <span
                            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white shadow-xs"
                            style={{ backgroundColor: accent }}
                          >
                            {isService ? (
                              <Sparkles className="h-4 w-4" />
                            ) : (
                              <Package className="h-4 w-4" />
                            )}
                          </span>
                          <div className="flex items-center gap-1">
                            {!isAr && (
                              <span className="font-mono text-[10px] text-ink-muted">{item.sku}</span>
                            )}
                            {(item.modifier_groups?.length ?? 0) > 0 && (
                              <Badge variant="info" className="text-[10px]">+</Badge>
                            )}
                          </div>
                        </div>

                        <p className="mt-2.5 line-clamp-2 text-sm font-bold leading-snug text-ink-primary">
                          {isAr ? item.name_ar : item.name_en}
                        </p>
                      </div>

                      <div className="space-y-1.5 border-t border-slate-100 pt-2.5 dark:border-slate-800/80">
                        <div className="flex items-center justify-between gap-1.5">
                          <FinancialAmount
                            amount={item.sale_price}
                            currency={currency}
                            locale={locale}
                            className="text-sm font-extrabold text-brand-primary"
                          />
                          {(item.branch_stock_qty !== undefined && item.branch_stock_qty !== null) || item.track_inventory ? (() => {
                            const qtyNum = Number(item.branch_stock_qty ?? item.current_stock ?? 0);
                            const stockClass =
                              qtyNum <= 0
                                ? 'bg-rose-50 text-rose-700 ring-1 ring-rose-500/20 dark:bg-rose-950/40 dark:text-rose-300'
                                : qtyNum <= 5
                                  ? 'bg-amber-50 text-amber-700 ring-1 ring-amber-500/20 dark:bg-amber-950/40 dark:text-amber-300'
                                  : 'bg-emerald-50 text-emerald-700 ring-1 ring-emerald-500/20 dark:bg-emerald-950/40 dark:text-emerald-300';
                            return (
                              <span
                                data-testid={`pos-item-stock-${item.sku}`}
                                className={cn(
                                  'rounded-full px-2 py-0.5 text-[10px] font-bold whitespace-nowrap tabular-nums',
                                  stockClass
                                )}
                              >
                                {isAr ? `متاح: ${qtyNum.toFixed(0)}` : `Qty: ${qtyNum.toFixed(0)}`}
                              </span>
                            );
                          })() : null}
                        </div>
                        {item.track_batch_expiry && item.nearest_expiry_date && (
                          <div
                            data-testid={`pos-item-expiry-${item.sku}`}
                            className="inline-flex items-center rounded-md bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800 ring-1 ring-amber-500/20 dark:bg-amber-950/40 dark:text-amber-300"
                          >
                            {isAr ? 'أقرب انتهاء: ' : 'Exp: '}
                            {formatHumanDate(item.nearest_expiry_date, isAr ? 'ar' : 'en')}
                          </div>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Cart & Checkout Side (4 cols) */}
        <aside className="flex min-h-0 flex-col bg-[var(--ui-surface)] shadow-[-4px_0_24px_-12px_rgba(15,23,42,0.08)] lg:col-span-4">
          {/* F&B Service Type + Table Selector + Customer */}
          <div className="shrink-0 space-y-2 border-b border-edge-subtle p-3">
            {fnbEnabled && (
              <div className="grid grid-cols-3 gap-1.5">
                {(['dine_in', 'takeaway', 'delivery'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setServiceType(st)}
                    className={cn(
                      'rounded-brand py-1.5 text-xs font-semibold transition-colors cursor-pointer',
                      serviceType === st
                        ? 'bg-brand-primary text-brand-primary-foreground'
                        : 'bg-surface-muted text-ink-secondary'
                    )}
                  >
                    {st === 'dine_in'
                      ? isAr ? 'محلي' : 'Dine-in'
                      : st === 'takeaway'
                        ? isAr ? 'سفري' : 'Takeaway'
                        : isAr ? 'توصيل' : 'Delivery'}
                  </button>
                ))}
              </div>
            )}

            <div className="flex items-center gap-2">
              {fnbEnabled && serviceType === 'dine_in' && (
                <Button
                  size="sm"
                  variant={selectedTable ? 'secondary' : 'outline'}
                  onClick={() => setTablesModalOpen(true)}
                  className="shrink-0"
                >
                  <UtensilsCrossed className="h-3.5 w-3.5" />
                  <span>{selectedTable ? selectedTable.code : isAr ? 'طاولة' : 'Table'}</span>
                </Button>
              )}

              <SmartCombobox
                size="sm"
                className="min-w-0 flex-1"
                aria-label={isAr ? 'العميل' : 'Customer'}
                placeholder={isAr ? 'اختر العميل...' : 'Select customer...'}
                clearable={false}
                value={contactId}
                options={contacts.map((c) => ({
                  value: c.id,
                  label: isAr ? c.name_ar : c.name_en,
                  sublabel: c.phone ?? c.code ?? undefined,
                  keywords: `${c.name_ar} ${c.name_en} ${c.phone ?? ''} ${c.code ?? ''}`,
                }))}
                onChange={(val) => {
                  if (val) setContactId(val);
                }}
              />
            </div>
          </div>

          {/* Cart Items List */}
          <div className="min-h-0 flex-1 overflow-y-auto p-3 space-y-2">
            {cart.length === 0 ? (
              <div className="flex h-full flex-col items-center justify-center gap-2 text-ink-muted py-12">
                <ShoppingCart className="h-10 w-10 opacity-40" />
                <p className="text-xs">{isAr ? 'السلة فارغة — اضغط على صنف أو امسح الباركود' : 'Cart is empty — tap an item or scan barcode'}</p>
              </div>
            ) : (
              cart.map((line, idx) => (
                <div
                  key={line.uid}
                  data-testid={`cart-line-${idx}`}
                  className="rounded-brand border border-edge-subtle bg-surface-muted/30 p-2.5 text-start"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-ink-primary">
                        {isAr ? line.item.name_ar : line.item.name_en}
                      </p>
                      {line.modifiers.length > 0 && (
                        <p className="text-[11px] text-brand-primary">
                          + {line.modifiers.map((m) => (isAr ? m.name_ar : m.name_en)).join('، ')}
                        </p>
                      )}
                      {line.note && <p className="text-[10px] text-ink-muted">{line.note}</p>}
                    </div>
                    <FinancialAmount
                      amount={cartTotals.lines[idx]?.total ?? '0'}
                      currency={currency}
                      locale={locale}
                      className="shrink-0 text-xs font-bold"
                    />
                  </div>

                  <div className="mt-2 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1">
                      <Button
                        size="icon"
                        variant="outline"
                        className="h-7 w-7"
                        onClick={() =>
                          setCart((prev) =>
                            prev
                              .map((l) => (l.uid === line.uid ? { ...l, quantity: l.quantity - 1 } : l))
                              .filter((l) => l.quantity > 0)
                          )
                        }
                      >
                        <Minus className="h-3 w-3" />
                      </Button>
                      <span className="w-7 text-center text-xs font-bold tabular-nums">{line.quantity}</span>
                      <Button
                        size="icon"
                        variant="outline"
                        className="h-7 w-7"
                        onClick={() =>
                          setCart((prev) =>
                            prev.map((l) => (l.uid === line.uid ? { ...l, quantity: l.quantity + 1 } : l))
                          )
                        }
                      >
                        <Plus className="h-3 w-3" />
                      </Button>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <span className="text-[10px] text-ink-muted">{isAr ? 'خصم%' : 'Disc%'}</span>
                      <Input
                        type="number"
                        min="0"
                        max="100"
                        dir="ltr"
                        value={line.discountPercent}
                        onChange={(e) =>
                          setCart((prev) =>
                            prev.map((l) => (l.uid === line.uid ? { ...l, discountPercent: e.target.value } : l))
                          )
                        }
                        className="h-7 w-14 px-1.5 text-xs tabular-nums"
                      />
                      <button
                        type="button"
                        onClick={() => setCart((prev) => prev.filter((l) => l.uid !== line.uid))}
                        className="p-1 text-red-600 cursor-pointer"
                        aria-label="Remove item"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Totals & Checkout Footer */}
          <div className="shrink-0 space-y-3 border-t border-slate-200/80 bg-gradient-to-b from-slate-50/70 to-slate-100/80 p-4 dark:border-slate-800 dark:from-slate-900/60 dark:to-slate-900">
            <div className="space-y-1.5 text-xs">
              <div className="flex justify-between text-ink-secondary">
                <span>{isAr ? 'المجموع قبل الضريبة' : 'Subtotal'}</span>
                <FinancialAmount amount={cartTotals.subtotal} currency={currency} locale={locale} />
              </div>
              <div className="flex justify-between text-ink-secondary">
                <span>{isAr ? 'ضريبة القيمة المضافة' : 'VAT'}</span>
                <FinancialAmount amount={cartTotals.taxAmount} currency={currency} locale={locale} />
              </div>
              <div className="flex justify-between border-t border-slate-200/90 pt-2 text-base font-extrabold dark:border-slate-700">
                <span>{isAr ? 'الإجمالي' : 'Grand Total'}</span>
                <span data-testid="cart-grand-total" className="text-brand-primary">
                  <FinancialAmount amount={cartTotals.total} currency={currency} locale={locale} className="text-lg font-extrabold" />
                </span>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={cart.length === 0}
                onClick={() => void handleHoldCart()}
              >
                <Clock className="h-4 w-4" />
                <span>{isAr ? 'تعليق' : 'Hold'}</span>
              </Button>
              <Button
                type="button"
                className="col-span-2 h-11 bg-emerald-600 text-sm font-extrabold text-white shadow-lg shadow-emerald-600/20 hover:bg-emerald-700"
                disabled={cart.length === 0}
                data-testid="open-checkout-btn"
                onClick={handleOpenCheckout}
              >
                <CreditCard className="h-4 w-4" />
                <span>{isAr ? 'الدفع وإصدار الفاتورة' : 'Pay & Print'}</span>
              </Button>
            </div>
          </div>
        </aside>
      </main>

      {/* Modals */}
      <ModifiersModal
        item={modifierItem}
        currency={currency}
        open={Boolean(modifierItem)}
        onOpenChange={(o) => !o && setModifierItem(null)}
        onConfirm={(mods, note) => {
          if (modifierItem) addItemDirect(modifierItem, mods, note);
        }}
      />

      <ManagerPinModal
        open={pinModalOpen}
        onOpenChange={setPinModalOpen}
        description={
          isAr
            ? `نسبة الخصم تتجاوز حد الكاشير (${maxCashierDiscount}%). أدخل رقم المشرف للمتابعة.`
            : `Discount exceeds cashier limit (${maxCashierDiscount}%). Enter Manager PIN.`
        }
        onConfirm={(pin) => {
          setApprovedManagerPin(pin);
          setCheckoutOpen(true);
        }}
      />

      <CheckoutModal
        open={checkoutOpen}
        onOpenChange={setCheckoutOpen}
        totalDue={cartTotals.total}
        currency={currency}
        submitting={submittingSale}
        onComplete={handleCompleteSale}
      />

      <ThermalReceiptPrint receipt={activeReceipt} open={receiptOpen} onOpenChange={setReceiptOpen} />

      <ShiftReportModal
        open={shiftModalOpen}
        onOpenChange={setShiftModalOpen}
        session={openSession}
        currency={currency}
        isOnline={isOnline}
        pendingCount={pendingCount}
        syncing={syncing}
        onSyncNow={runSyncNow}
        onClosed={async () => {
          await setOpenSessionState(null);
          navigate('/shift');
        }}
      />

      <CashMovementModal
        open={cashMovementOpen}
        onOpenChange={setCashMovementOpen}
        session={openSession}
        counterAccounts={counterAccounts}
        currency={currency}
        isOnline={isOnline}
        onRecorded={async (updatedSession) => {
          await setOpenSessionState(updatedSession);
        }}
      />

      <RefundModal
        open={refundModalOpen}
        onOpenChange={setRefundModalOpen}
        sessionId={openSession.id}
        currency={currency}
        onRefunded={() => void refreshPendingCount()}
      />

      {/* Held Orders Dialog */}
      <Dialog open={heldModalOpen} onOpenChange={setHeldModalOpen}>
        <DialogContent size="md">
          <DialogHeader>
            <DialogTitle>{isAr ? 'الفواتير المعلّقة' : 'Held Orders'}</DialogTitle>
          </DialogHeader>
          <DialogBody className="space-y-2">
            {heldOrders.length === 0 ? (
              <p className="py-6 text-center text-xs text-ink-muted">{isAr ? 'لا توجد فواتير معلقة' : 'No held orders'}</p>
            ) : (
              heldOrders.map((h) => (
                <div
                  key={h.id}
                  className="flex items-center justify-between rounded-brand border border-edge-subtle p-3"
                >
                  <div className="text-start">
                    <p className="text-sm font-semibold">{h.label}</p>
                    <p className="text-xs text-ink-muted">
                      {h.lines.length} {isAr ? 'أصناف' : 'items'} · <FinancialAmount amount={h.total} currency={currency} locale={locale} />
                    </p>
                  </div>
                  <Button size="sm" onClick={() => void handleResumeHeld(h)}>
                    {isAr ? 'استعادة للسلة' : 'Resume'}
                  </Button>
                </div>
              ))
            )}
          </DialogBody>
        </DialogContent>
      </Dialog>

      {/* Dining Tables Picker Dialog (F&B) */}
      <Dialog open={tablesModalOpen} onOpenChange={setTablesModalOpen}>
        <DialogContent size="lg">
          <DialogHeader>
            <DialogTitle>{isAr ? 'اختيار الصالة والطاولة' : 'Select Dining Table'}</DialogTitle>
          </DialogHeader>
          <DialogBody className="space-y-4">
            {diningAreas.map((area) => (
              <div key={area.id} className="space-y-2">
                <h3 className="text-xs font-bold text-ink-secondary">{isAr ? area.name_ar : area.name_en}</h3>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {tables
                    .filter((t) => t.dining_area_id === area.id)
                    .map((tbl) => (
                      <button
                        key={tbl.id}
                        type="button"
                        onClick={() => {
                          setSelectedTable(tbl);
                          setTablesModalOpen(false);
                        }}
                        className={cn(
                          'flex flex-col items-start gap-1 rounded-brand border p-3 text-start cursor-pointer',
                          selectedTable?.id === tbl.id
                            ? 'border-brand-primary bg-brand-primary-soft'
                            : tbl.status === 'occupied'
                              ? 'border-amber-500/40 bg-amber-50 dark:bg-amber-950/30'
                              : 'border-edge-subtle bg-surface-card hover:bg-surface-muted'
                        )}
                      >
                        <div className="flex w-full items-center justify-between">
                          <span className="font-mono text-xs font-bold">{tbl.code}</span>
                          <Badge variant={tbl.status === 'available' ? 'success' : 'warning'}>
                            {tbl.status === 'available'
                              ? isAr ? 'متاحة' : 'Available'
                              : tbl.status === 'occupied'
                                ? isAr ? 'مشغولة' : 'Occupied'
                                : tbl.status === 'reserved'
                                  ? isAr ? 'محجوزة' : 'Reserved'
                                  : isAr ? 'تنظيف' : 'Cleaning'}
                          </Badge>
                        </div>
                        <span className="text-xs font-medium">{isAr ? tbl.name_ar : tbl.name_en}</span>
                      </button>
                    ))}
                </div>
              </div>
            ))}
          </DialogBody>
        </DialogContent>
      </Dialog>
    </div>
  );
}
