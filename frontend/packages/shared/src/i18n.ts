export type AppLocale = 'ar' | 'en';

export interface BilingualTerm {
  readonly ar: string;
  readonly en: string;
}

/**
 * Mandatory Business Terminology Dictionary (100% Arabic Business / 100% English Business).
 * Zero technical/developer jargon is allowed in end-user views.
 */
export const BUSINESS_TERMS = {
  // Invoice & E-Invoicing
  invoiceTypeB2B: { ar: 'فاتورة منشآت', en: 'Business Invoice' },
  invoiceTypeB2C: { ar: 'فاتورة مبسطة', en: 'Simplified Invoice' },
  taxInvoice: { ar: 'فاتورة ضريبية', en: 'Tax Invoice' },
  creditNote: { ar: 'إشعار دائن', en: 'Credit Note' },
  eInvoicingTitle: { ar: 'الفوترة الإلكترونية المعتمدة', en: 'Certified E-Invoicing' },
  eInvoicingQrLabel: { ar: 'رمز الاستجابة الضريبي', en: 'Tax Verification Code' },
  sellerName: { ar: 'اسم المنشأة', en: 'Business Name' },
  vatNumber: { ar: 'الرقم الضريبي', en: 'Tax Registration Number' },
  vatLabel: { ar: 'ضريبة القيمة المضافة', en: 'Value Added Tax' },
  issuedAt: { ar: 'تاريخ ووقت الإصدار', en: 'Issued Date & Time' },
  totalWithVat: { ar: 'الإجمالي شامل الضريبة', en: 'Total Including Tax' },
  taxSequence: { ar: 'التسلسل الضريبي', en: 'Tax Sequence' },
  auditorTechnicalDetails: { ar: 'تفاصيل التحقق الفني', en: 'Technical Verification Details' },

  // Activity & Documents
  activityLog: { ar: 'سجل المتابعة والملاحظات', en: 'Activity & Follow-up Log' },
  printableFile: { ar: 'ملف للطباعة', en: 'Printable File' },
  downloadInvoice: { ar: 'تنزيل الفاتورة', en: 'Download Invoice' },
  downloadQuote: { ar: 'تنزيل عرض السعر', en: 'Download Quote' },
  downloadReport: { ar: 'تنزيل التقرير للطباعة', en: 'Download Printable Report' },

  // Spreadsheets & Import
  excelSpreadsheet: { ar: 'جدول بيانات إكسل', en: 'Excel Spreadsheet' },
  excelImportExport: { ar: 'استيراد وتصدير إكسل', en: 'Excel Import & Export' },
  preImportValidation: { ar: 'الفحص المسبق للبيانات', en: 'Pre-Import Validation' },

  // Liquidity & Startup Metrics
  burnRate: { ar: 'معدل المصروف الشهري', en: 'Monthly Burn Rate' },
  cashRunway: { ar: 'عمر السيولة المتوقع', en: 'Projected Cash Runway' },
  totalLiquidity: { ar: 'إجمالي السيولة المتاحة', en: 'Total Available Liquidity' },
  partnersNet: { ar: 'صافي جاري الشركاء', en: 'Partners Net Balance' },

  // Connectivity & POS
  online: { ar: 'متصل', en: 'Online' },
  offline: { ar: 'العمل دون اتصال', en: 'Offline Mode' },
  syncInvoices: { ar: 'مزامنة الفواتير', en: 'Sync Invoices' },
  pointOfSale: { ar: 'نقاط البيع', en: 'Point of Sale' },
  posTerminal: { ar: 'نقطة البيع', en: 'Point of Sale Terminal' },
  kitchenDisplay: { ar: 'شاشة المطبخ', en: 'Kitchen Display' },
  supervisorPin: { ar: 'رمز المشرف', en: 'Supervisor Code' },
  interimCountReport: { ar: 'الجرد المرحلي للوردية', en: 'Interim Shift Count' },
  shiftCloseReport: { ar: 'إغلاق الوردية النهائي', en: 'Final Shift Closure' },
  holdOrder: { ar: 'تعليق الطلب', en: 'Hold Order' },
  cashDeposit: { ar: 'إيداع نقدي بالدرج', en: 'Cash Deposit' },
  cashWithdrawal: { ar: 'سحب نقدي من الدرج', en: 'Cash Withdrawal' },

  // Profile & Active Sessions
  myProfile: { ar: 'الملف الشخصي', en: 'My Profile' },
  profilePreferences: { ar: 'المعلومات والتفضيلات', en: 'Info & Preferences' },
  securityPassword: { ar: 'الأمان وكلمة المرور', en: 'Security & Password' },
  activeSessions: { ar: 'الأجهزة والجلسات النشطة', en: 'Active Devices & Sessions' },
  currentSession: { ar: 'الجلسة الحالية', en: 'Current Session' },
  revokeSession: { ar: 'إنهاء الجلسة', en: 'End Session' },
  revokeOtherSessions: { ar: 'إنهاء جميع الجلسات الأخرى', en: 'Sign Out Other Devices' },

  // Platform & Super Admin Commercial Terms
  monthlyRecurringRevenue: { ar: 'الإيراد الشهري المتكرر', en: 'Monthly Recurring Revenue' },
  websiteAndBranding: { ar: 'محتوى الموقع والهوية', en: 'Website & Branding' },
  portalIdentifier: { ar: 'معرّف الرابط', en: 'Portal Address' },
  mailService: { ar: 'خدمة البريد الإلكتروني', en: 'Email Service' },
  testMode: { ar: 'الوضع التجريبي', en: 'Test Mode' },
  liveMode: { ar: 'الوضع الفعلي', en: 'Live Mode' },
  integrationLink: { ar: 'رابط التكامل', en: 'Integration Endpoint' },
  subscriptionAndInvoices: { ar: 'الاشتراك والفواتير', en: 'Subscription & Invoices' },

  // Workspace Modes
  founderMode: { ar: 'وضع المؤسس', en: 'Founder Mode' },
  accountantMode: { ar: 'وضع المحاسب', en: 'Accountant Mode' },
  itemCode: { ar: 'رمز الصنف', en: 'Item Code' },
  barcode: { ar: 'الباركود', en: 'Barcode' },
} as const satisfies Record<string, BilingualTerm>;

export type BusinessTermKey = keyof typeof BUSINESS_TERMS;

/**
 * Technical developer terms strictly banned from appearing in Arabic end-user screens.
 * Used by automated QA / i18n audit tests.
 */
export const FORBIDDEN_ARABIC_TECHNICAL_TERMS = [
  'Tag 1',
  'Tag 2',
  'Tag 3',
  'Tag 4',
  'Tag 5',
  'ZATCA TLV QR',
  'Phase 1 & 2',
  'ZATCA Phase',
  'Chatter',
  'Dry-Run',
  'Burn Rate',
  'Runway',
  'B2B',
  'B2C',
] as const;

export function normalizeAppLocale(localeOrDir: string | null | undefined): AppLocale {
  if (!localeOrDir) return 'ar';
  const lowered = localeOrDir.toLowerCase();
  if (lowered === 'ltr' || lowered.startsWith('en')) {
    return 'en';
  }
  return 'ar';
}

export function tBusiness(key: BusinessTermKey, locale: AppLocale): string {
  return BUSINESS_TERMS[key][locale];
}

export function pickLocalized(ar: string, en: string, locale: AppLocale): string {
  return locale === 'ar' ? ar : en;
}

export function getInvoiceTypeLabel(type: 'b2b' | 'b2c' | string, locale: AppLocale): string {
  return type.toLowerCase() === 'b2c'
    ? BUSINESS_TERMS.invoiceTypeB2C[locale]
    : BUSINESS_TERMS.invoiceTypeB2B[locale];
}

export function getInvoiceStatusLabel(status: string, locale: AppLocale): string {
  const map: Record<string, BilingualTerm> = {
    draft: { ar: 'مسودة', en: 'Draft' },
    posted: { ar: 'مرحّلة', en: 'Posted' },
    partially_paid: { ar: 'مدفوعة جزئياً', en: 'Partially Paid' },
    paid: { ar: 'مدفوعة بالكامل', en: 'Paid' },
    credited: { ar: 'معدّلة بإشعار دائن', en: 'Credited' },
  };
  return map[status]?.[locale] ?? status;
}

export function getQuoteStatusLabel(status: string, locale: AppLocale): string {
  const map: Record<string, BilingualTerm> = {
    draft: { ar: 'مسودة', en: 'Draft' },
    sent: { ar: 'مُرسل للعميل', en: 'Sent' },
    accepted: { ar: 'مقبول', en: 'Accepted' },
    rejected: { ar: 'مرفوض', en: 'Rejected' },
    converted: { ar: 'محوّل لفاتورة', en: 'Converted' },
    expired: { ar: 'منتهي الصلاحية', en: 'Expired' },
  };
  return map[status]?.[locale] ?? status;
}

export function getExpenseStatusLabel(status: string, locale: AppLocale): string {
  const map: Record<string, BilingualTerm> = {
    draft: { ar: 'مسودة', en: 'Draft' },
    posted: { ar: 'مرحّل', en: 'Posted' },
    partially_paid: { ar: 'مدفوع جزئياً', en: 'Partially Paid' },
    paid: { ar: 'مدفوع بالكامل', en: 'Paid' },
  };
  return map[status]?.[locale] ?? status;
}

export function getJournalStatusLabel(status: string, locale: AppLocale): string {
  const map: Record<string, BilingualTerm> = {
    draft: { ar: 'مسودة', en: 'Draft' },
    posted: { ar: 'مرحّل', en: 'Posted' },
    reversed: { ar: 'معكوس', en: 'Reversed' },
  };
  return map[status]?.[locale] ?? status;
}

export function getTenantStatusLabel(status: string, locale: AppLocale): string {
  const map: Record<string, BilingualTerm> = {
    trial: { ar: 'فترة تجريبية', en: 'Trial' },
    active: { ar: 'نشط', en: 'Active' },
    grace: { ar: 'فترة سماح', en: 'Grace Period' },
    readonly: { ar: 'للقراءة فقط', en: 'Read-Only' },
    suspended: { ar: 'موقوف', en: 'Suspended' },
  };
  return map[status]?.[locale] ?? status;
}

export function getPaymentMethodLabel(method: string, locale: AppLocale): string {
  const map: Record<string, BilingualTerm> = {
    cash: { ar: 'نقدي', en: 'Cash' },
    bank_transfer: { ar: 'تحويل بنكي', en: 'Bank Transfer' },
    mada: { ar: 'بطاقة مدى', en: 'Mada Card' },
    card: { ar: 'بطاقة ائتمانية', en: 'Credit Card' },
    cheque: { ar: 'شيك بنكي', en: 'Cheque' },
  };
  return map[method]?.[locale] ?? method;
}

export function getAccountTypeLabel(type: string, locale: AppLocale): string {
  const map: Record<string, BilingualTerm> = {
    asset: { ar: 'الأصول', en: 'Assets' },
    liability: { ar: 'الالتزامات', en: 'Liabilities' },
    equity: { ar: 'حقوق الملكية', en: 'Equity' },
    revenue: { ar: 'الإيرادات', en: 'Revenue' },
    expense: { ar: 'المصروفات', en: 'Expenses' },
  };
  return map[type]?.[locale] ?? type;
}

export function getTicketStatusLabel(status: string, locale: AppLocale): string {
  const map: Record<string, BilingualTerm> = {
    open: { ar: 'مفتوحة', en: 'Open' },
    in_progress: { ar: 'قيد المعالجة', en: 'In Progress' },
    waiting_customer: { ar: 'بانتظار ردك', en: 'Awaiting Reply' },
    resolved: { ar: 'تم الحل', en: 'Resolved' },
    closed: { ar: 'مغلقة', en: 'Closed' },
  };
  return map[status]?.[locale] ?? status;
}

export function getTicketPriorityLabel(priority: string, locale: AppLocale): string {
  const map: Record<string, BilingualTerm> = {
    low: { ar: 'منخفضة', en: 'Low' },
    medium: { ar: 'متوسطة', en: 'Medium' },
    high: { ar: 'مرتفعة', en: 'High' },
    urgent: { ar: 'عاجلة', en: 'Urgent' },
  };
  return map[priority]?.[locale] ?? priority;
}

export function getPosRegisterModeLabel(mode: string, locale: AppLocale): string {
  const map: Record<string, BilingualTerm> = {
    retail: { ar: 'تجزئة', en: 'Retail' },
    fnb: { ar: 'مطاعم وكافيهات', en: 'Restaurants & Cafes' },
    hybrid: { ar: 'تجزئة ومطاعم', en: 'Hybrid' },
  };
  return map[mode]?.[locale] ?? mode;
}

export interface HumanDateOptions {
  timeZone?: string;
}

const ARABIC_GREGORIAN_MONTHS = [
  'يناير',
  'فبراير',
  'مارس',
  'أبريل',
  'مايو',
  'يونيو',
  'يوليو',
  'أغسطس',
  'سبتمبر',
  'أكتوبر',
  'نوفمبر',
  'ديسمبر',
] as const;

const ENGLISH_SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

function parseDateInput(input: string | Date | null | undefined): Date | null {
  if (!input) return null;
  if (input instanceof Date) {
    return Number.isNaN(input.getTime()) ? null : input;
  }
  const trimmed = input.trim();
  if (!trimmed) return null;

  // Handle pure YYYY-MM-DD dates without timezone day-shift
  const dateOnlyMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (dateOnlyMatch) {
    const year = Number(dateOnlyMatch[1]);
    const month = Number(dateOnlyMatch[2]);
    const day = Number(dateOnlyMatch[3]);
    const d = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
    return Number.isNaN(d.getTime()) ? null : d;
  }

  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function extractZonedParts(
  date: Date,
  timeZone?: string
): { year: number; month: number; day: number; hour: number; minute: number } {
  const formatter = new Intl.DateTimeFormat('en-US', {
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    hour12: false,
    ...(timeZone ? { timeZone } : {}),
  });
  const parts = formatter.formatToParts(date);
  const pick = (type: string): number => Number(parts.find((p) => p.type === type)?.value ?? 0);
  const rawHour = pick('hour');
  return {
    year: pick('year'),
    month: pick('month'),
    day: pick('day'),
    hour: rawHour === 24 ? 0 : rawHour,
    minute: pick('minute'),
  };
}

/**
 * Formats an ISO date or YYYY-MM-DD string into a clean human-readable date:
 * - AR: "25 ديسمبر 2026"
 * - EN: "Dec 25, 2026"
 */
export function formatHumanDate(
  input: string | Date | null | undefined,
  locale: AppLocale | 'ar-SA' | 'en-US' = 'ar',
  options?: HumanDateOptions
): string {
  const date = parseDateInput(input);
  if (!date) return '—';

  const appLocale = normalizeAppLocale(locale);
  const isDateOnly = typeof input === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(input.trim());
  const parts = extractZonedParts(date, isDateOnly ? 'UTC' : options?.timeZone);

  const monthIdx = Math.max(0, Math.min(11, parts.month - 1));
  if (appLocale === 'ar') {
    const monthName = ARABIC_GREGORIAN_MONTHS[monthIdx] ?? '';
    return `${parts.day} ${monthName} ${parts.year}`;
  }
  const monthName = ENGLISH_SHORT_MONTHS[monthIdx] ?? '';
  return `${monthName} ${parts.day}, ${parts.year}`;
}

/**
 * Formats an ISO timestamp into an elegant human-readable date & time:
 * - AR: "25 ديسمبر 2026 — 09:22 م"
 * - EN: "Dec 25, 2026 — 09:22 PM"
 */
export function formatHumanDateTime(
  input: string | Date | null | undefined,
  locale: AppLocale | 'ar-SA' | 'en-US' = 'ar',
  options?: HumanDateOptions
): string {
  const date = parseDateInput(input);
  if (!date) return '—';

  const appLocale = normalizeAppLocale(locale);
  const parts = extractZonedParts(date, options?.timeZone);

  const monthIdx = Math.max(0, Math.min(11, parts.month - 1));
  const isPm = parts.hour >= 12;
  const hour12 = parts.hour % 12 === 0 ? 12 : parts.hour % 12;
  const hh = String(hour12).padStart(2, '0');
  const mm = String(parts.minute).padStart(2, '0');

  if (appLocale === 'ar') {
    const monthName = ARABIC_GREGORIAN_MONTHS[monthIdx] ?? '';
    const period = isPm ? 'م' : 'ص';
    return `${parts.day} ${monthName} ${parts.year} — ${hh}:${mm} ${period}`;
  }

  const monthName = ENGLISH_SHORT_MONTHS[monthIdx] ?? '';
  const period = isPm ? 'PM' : 'AM';
  return `${monthName} ${parts.day}, ${parts.year} — ${hh}:${mm} ${period}`;
}
