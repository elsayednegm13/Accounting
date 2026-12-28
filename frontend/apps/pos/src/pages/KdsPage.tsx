import * as React from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, CheckCircle2, ChefHat, Clock, Flame, RefreshCw, Utensils } from 'lucide-react';
import { Badge, Button, cn, notify, useAccountingUi } from '@accounting/ui';
import { usePosAuth } from '../context/PosAuthContext';
import { posApi, type PosKitchenTicketDto } from '../lib/api';
import { createPosEchoClient } from '../lib/reverb';

function kdsStatusLabel(status: PosKitchenTicketDto['status'], isAr: boolean): string {
  const map: Record<PosKitchenTicketDto['status'], [string, string]> = {
    pending: ['قيد الانتظار', 'Pending'],
    preparing: ['جاري التحضير', 'Preparing'],
    ready: ['جاهز للتقديم', 'Ready'],
    served: ['تم التقديم', 'Served'],
    cancelled: ['ملغى', 'Cancelled'],
  };
  return (map[status] ?? [status, status])[isAr ? 0 : 1];
}

function stationLabel(st: string, isAr: boolean): string {
  const map: Record<string, [string, string]> = {
    all: ['كل المحطات', 'All Stations'],
    main: ['المطبخ الرئيسي', 'Main Kitchen'],
    hot: ['القسم الساخن', 'Hot Kitchen'],
    cold: ['القسم البارد', 'Cold Kitchen'],
    barista: ['الباريستا والمشروبات', 'Barista & Drinks'],
    grill: ['المشاوي', 'Grill'],
    bakery: ['المخبوزات والحلويات', 'Bakery & Pastry'],
  };
  return (map[st.toLowerCase()] ?? [st, st])[isAr ? 0 : 1];
}

function serviceTypeLabel(st: string, isAr: boolean): string {
  const map: Record<string, [string, string]> = {
    dine_in: ['محلي', 'Dine-in'],
    takeaway: ['سفري', 'Takeaway'],
    delivery: ['توصيل', 'Delivery'],
    counter: ['البيع المباشر', 'Counter'],
  };
  return (map[st] ?? [st, st])[isAr ? 0 : 1];
}

export function KdsPage(): React.JSX.Element {
  const navigate = useNavigate();
  const { direction } = useAccountingUi();
  const isAr = direction === 'rtl';
  const { bootstrap, activeRegister } = usePosAuth();

  const [tickets, setTickets] = React.useState<PosKitchenTicketDto[]>([]);
  const [station, setStation] = React.useState<string>('all');
  const [loading, setLoading] = React.useState(true);
  const [updatingId, setUpdatingId] = React.useState<string | null>(null);

  const branchId = activeRegister?.branch_id ?? bootstrap?.user.default_branch_id ?? undefined;

  const [wsConnected, setWsConnected] = React.useState(false);

  const loadTickets = React.useCallback(async () => {
    try {
      const res = await posApi.listKdsTickets({ branch_id: branchId, station: station === 'all' ? undefined : station });
      setTickets(res.tickets);
    } catch {
      // keep current tickets if offline hiccup
    } finally {
      setLoading(false);
    }
  }, [branchId, station]);

  React.useEffect(() => {
    void loadTickets();
    if (wsConnected) {
      return;
    }
    const timer = window.setInterval(() => void loadTickets(), 10000);
    return () => window.clearInterval(timer);
  }, [loadTickets, wsConnected]);

  // Subscribe to Laravel Reverb KDS channel for real-time updates (disables fallback polling while connected)
  React.useEffect(() => {
    if (!bootstrap?.tenant.id || !branchId) return;
    const echo = createPosEchoClient();
    if (!echo) return;

    const pusherConn = (echo as unknown as {
      connector?: {
        pusher?: {
          connection?: {
            state?: string;
            bind?: (ev: string, cb: () => void) => void;
            unbind?: (ev: string, cb: () => void) => void;
          };
        };
      };
    }).connector?.pusher?.connection;

    const handleConnected = (): void => setWsConnected(true);
    const handleDisconnected = (): void => setWsConnected(false);

    if (pusherConn?.state === 'connected') {
      setWsConnected(true);
    }
    pusherConn?.bind?.('connected', handleConnected);
    pusherConn?.bind?.('disconnected', handleDisconnected);
    pusherConn?.bind?.('unavailable', handleDisconnected);
    pusherConn?.bind?.('failed', handleDisconnected);

    const channelName = `tenant.${bootstrap.tenant.id}.pos.kds.${branchId}`;
    const channel = echo.private(channelName);
    channel.listen('.pos.kds.ticket.updated', (event: { ticket?: PosKitchenTicketDto }) => {
      const incoming = event.ticket;
      if (!incoming) return;
      setTickets((prev) => {
        if (incoming.status === 'served' || incoming.status === 'cancelled') {
          return prev.filter((t) => t.id !== incoming.id);
        }
        const exists = prev.some((t) => t.id === incoming.id);
        return exists ? prev.map((t) => (t.id === incoming.id ? incoming : t)) : [...prev, incoming];
      });
    });

    return () => {
      pusherConn?.unbind?.('connected', handleConnected);
      pusherConn?.unbind?.('disconnected', handleDisconnected);
      pusherConn?.unbind?.('unavailable', handleDisconnected);
      pusherConn?.unbind?.('failed', handleDisconnected);
      setWsConnected(false);
      echo.leave(channelName);
      echo.disconnect();
    };
  }, [bootstrap?.tenant.id, branchId]);

  const stations = React.useMemo(() => {
    const set = new Set<string>(['all']);
    tickets.forEach((t) => set.add(t.station));
    return Array.from(set);
  }, [tickets]);

  const advanceStatus = async (ticket: PosKitchenTicketDto): Promise<void> => {
    const nextStatus: PosKitchenTicketDto['status'] =
      ticket.status === 'pending'
        ? 'preparing'
        : ticket.status === 'preparing'
          ? 'ready'
          : 'served';

    setUpdatingId(ticket.id);
    try {
      const res = await posApi.updateKdsTicketStatus(ticket.id, nextStatus);
      setTickets((prev) =>
        nextStatus === 'served'
          ? prev.filter((t) => t.id !== ticket.id)
          : prev.map((t) => (t.id === ticket.id ? res.ticket : t))
      );
      notify.success(
        isAr
          ? `تم تحديث تذكرة المطبخ ${ticket.ticket_number} إلى «${kdsStatusLabel(nextStatus, true)}»`
          : `Ticket ${ticket.ticket_number} moved to ${kdsStatusLabel(nextStatus, false)}`
      );
    } catch (err) {
      notify.error(err instanceof Error ? err.message : 'Status update failed');
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-surface-canvas text-ink-primary">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-edge-subtle bg-surface-card px-4 py-3 shadow-xs">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-brand bg-brand-primary text-brand-primary-foreground">
            <ChefHat className="h-5 w-5" />
          </div>
          <div className="text-start">
            <h1 className="text-base font-bold">{isAr ? 'شاشة المطبخ المباشرة' : 'Live Kitchen Display'}</h1>
            <p className="text-xs text-ink-muted">{bootstrap?.tenant.name}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {stations.map((st) => (
            <Button
              key={st}
              size="sm"
              variant={station === st ? 'primary' : 'outline'}
              onClick={() => setStation(st)}
            >
              {stationLabel(st, isAr)}
            </Button>
          ))}
          <Button size="sm" variant="outline" onClick={() => void loadTickets()}>
            <RefreshCw className="h-4 w-4" />
          </Button>
          <Button size="sm" variant="secondary" onClick={() => navigate('/pos')}>
            <ArrowRight className="h-4 w-4 ltr:rotate-180" />
            <span>{isAr ? 'عودة لنقطة البيع' : 'Back to Register'}</span>
          </Button>
        </div>
      </header>

      <main className="flex-1 p-4">
        {loading ? (
          <p className="py-12 text-center text-sm text-ink-muted">{isAr ? 'جاري تحميل تذاكر المطبخ...' : 'Loading KDS tickets...'}</p>
        ) : tickets.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 py-20 text-ink-muted">
            <Utensils className="h-12 w-12 opacity-40" />
            <p className="text-sm font-medium">{isAr ? 'لا توجد طلبات قيد التحضير حالياً' : 'No active kitchen tickets'}</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {tickets.map((ticket) => {
              const elapsedMins = Math.max(
                0,
                Math.floor((Date.now() - new Date(ticket.created_at).getTime()) / 60000)
              );
              const statusBadgeVariant =
                ticket.status === 'ready'
                  ? 'success'
                  : ticket.status === 'preparing'
                    ? 'warning'
                    : 'info';

              const nextLabel =
                ticket.status === 'pending'
                  ? isAr ? 'بدء التحضير' : 'Start Preparing'
                  : ticket.status === 'preparing'
                    ? isAr ? 'جاهز للتقديم' : 'Mark Ready'
                    : isAr ? 'تم التقديم' : 'Mark Served';

              return (
                <article
                  key={ticket.id}
                  data-testid={`kds-ticket-${ticket.id}`}
                  className={cn(
                    'flex flex-col justify-between rounded-brand border-2 bg-surface-card p-4 shadow-sm',
                    ticket.status === 'ready'
                      ? 'border-emerald-500'
                      : ticket.status === 'preparing'
                        ? 'border-amber-500'
                        : 'border-brand-primary'
                  )}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 border-b border-edge-subtle pb-2.5">
                      <div className="text-start">
                        <p className="font-mono text-sm font-bold">{ticket.ticket_number}</p>
                        <p className="text-xs text-ink-muted">
                          {stationLabel(ticket.station, isAr)} · {ticket.table_label || serviceTypeLabel(ticket.service_type, isAr)}
                        </p>
                      </div>
                      <div className="flex flex-col items-end gap-1">
                        <Badge
                          variant={statusBadgeVariant}
                          data-testid={`kds-status-${ticket.id}`}
                          data-status={ticket.status}
                        >
                          {kdsStatusLabel(ticket.status, isAr)}
                        </Badge>
                        <span className="inline-flex items-center gap-1 text-[11px] text-ink-muted tabular-nums">
                          <Clock className="h-3 w-3" /> {elapsedMins} {isAr ? 'د' : 'm'}
                        </span>
                      </div>
                    </div>

                    <ul className="my-3 space-y-2 text-start">
                      {ticket.items_snapshot.map((item, idx) => (
                        <li key={idx} className="rounded bg-surface-muted/50 px-2.5 py-1.5 text-sm">
                          <div className="flex items-center justify-between font-bold">
                            <span>{item.item_name}</span>
                            <span className="font-mono text-brand-primary tabular-nums">×{Number(item.quantity)}</span>
                          </div>
                          {item.modifiers && item.modifiers.length > 0 && (
                            <p className="mt-0.5 text-xs text-amber-700 dark:text-amber-300">
                              + {item.modifiers.map((m) => (isAr ? m.name_ar : m.name_en)).join('، ')}
                            </p>
                          )}
                          {item.notes && <p className="mt-0.5 text-xs italic text-ink-secondary">{item.notes}</p>}
                        </li>
                      ))}
                    </ul>
                  </div>

                  <Button
                    type="button"
                    className="w-full h-11 font-bold"
                    loading={updatingId === ticket.id}
                    data-testid={`kds-action-${ticket.id}`}
                    onClick={() => void advanceStatus(ticket)}
                  >
                    {ticket.status === 'pending' ? (
                      <Flame className="h-4 w-4" />
                    ) : (
                      <CheckCircle2 className="h-4 w-4" />
                    )}
                    <span>{nextLabel}</span>
                  </Button>
                </article>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
