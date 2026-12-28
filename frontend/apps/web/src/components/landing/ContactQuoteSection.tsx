'use client';

import * as React from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { CheckCircle2, Send } from 'lucide-react';
import { toast } from 'sonner';
import { StyledSelect } from '@accounting/ui';
import {
  resolveContactFormConfig,
  submitPublicContact,
  submitPublicQuoteRequest,
  type CreatedContactLead,
  type CreatedWebsiteTicket,
  type PublicSitePayload,
  type WebLocale,
} from '../../lib/public-site';

export type ContactTabKey = 'contact' | 'quote';

export interface ContactQuoteSectionProps {
  site: PublicSitePayload;
  locale: WebLocale;
  activeTab: ContactTabKey;
  onChangeTab: (tab: ContactTabKey) => void;
  selectedPlanId: string;
  onChangeSelectedPlanId: (planId: string) => void;
  disableToaster?: boolean;
}

export function ContactQuoteSection({
  site,
  locale,
  activeTab,
  onChangeTab,
  selectedPlanId,
  onChangeSelectedPlanId,
  disableToaster = false,
}: ContactQuoteSectionProps): React.JSX.Element {
  const reducedMotion = useReducedMotion();
  const isAr = locale === 'ar';
  const contactConfig = React.useMemo(() => resolveContactFormConfig(site), [site]);

  const [contactSubmitting, setContactSubmitting] = React.useState(false);
  const [createdTicket, setCreatedTicket] = React.useState<CreatedWebsiteTicket | null>(null);
  const [contactForm, setContactForm] = React.useState({
    requester_name: '',
    requester_email: '',
    requester_phone: '',
    requester_company: '',
    department: 'sales' as 'sales' | 'technical' | 'billing' | 'accounting_support' | 'general',
    subject: '',
    message: '',
  });

  const [quoteSubmitting, setQuoteSubmitting] = React.useState(false);
  const [createdLead, setCreatedLead] = React.useState<CreatedContactLead | null>(null);
  const [quoteForm, setQuoteForm] = React.useState({
    name: '',
    email: '',
    phone: '',
    company_name: '',
    branches_count: '3',
    employees_count: '10-25',
    subject: '',
    message: '',
  });

  const handleContactSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setContactSubmitting(true);
    try {
      const ticket = await submitPublicContact({
        requester_name: contactForm.requester_name.trim(),
        requester_email: contactForm.requester_email.trim(),
        requester_phone: contactForm.requester_phone.trim() || undefined,
        requester_company: contactForm.requester_company.trim() || undefined,
        department: contactForm.department,
        subject: contactForm.subject.trim(),
        message: contactForm.message.trim(),
      });
      setCreatedTicket(ticket);
      setContactForm({
        requester_name: '',
        requester_email: '',
        requester_phone: '',
        requester_company: '',
        department: 'sales',
        subject: '',
        message: '',
      });
      if (!disableToaster) {
        toast.success(
          isAr
            ? `تم استلام رسالتك بنجاح برقم مرجعي ${ticket.ticket_number}`
            : `Message received successfully with reference ${ticket.ticket_number}`
        );
      }
    } catch (err) {
      if (!disableToaster) {
        toast.error(err instanceof Error ? err.message : isAr ? 'تعذر إرسال الطلب' : 'Failed to submit request');
      }
    } finally {
      setContactSubmitting(false);
    }
  };

  const handleQuoteSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setQuoteSubmitting(true);
    try {
      const parsedBranches = Number.parseInt(quoteForm.branches_count, 10);
      const isUuidPlan = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        selectedPlanId
      );

      const lead = await submitPublicQuoteRequest({
        inquiry_type: 'quote_request',
        name: quoteForm.name.trim(),
        email: quoteForm.email.trim(),
        phone: quoteForm.phone.trim() || undefined,
        company_name: quoteForm.company_name.trim() || undefined,
        branches_count: Number.isFinite(parsedBranches) && parsedBranches > 0 ? parsedBranches : undefined,
        employees_count: quoteForm.employees_count || undefined,
        interested_plan_id: isUuidPlan ? selectedPlanId : undefined,
        subject:
          quoteForm.subject.trim() ||
          (isAr ? 'طلب عرض سعر مخصص للمنشأة' : 'Custom Business Quote Request'),
        message: quoteForm.message.trim(),
      });
      setCreatedLead(lead);
      setQuoteForm((prev) => ({
        ...prev,
        name: '',
        email: '',
        phone: '',
        company_name: '',
        subject: '',
        message: '',
      }));
      if (!disableToaster) {
        toast.success(
          isAr
            ? `تم استلام طلب عرض السعر بنجاح برقم ${lead.lead_number}`
            : `Quote request submitted with reference ${lead.lead_number}`
        );
      }
    } catch (err) {
      if (!disableToaster) {
        toast.error(
          err instanceof Error ? err.message : isAr ? 'تعذر إرسال طلب عرض السعر' : 'Failed to submit quote request'
        );
      }
    } finally {
      setQuoteSubmitting(false);
    }
  };

  return (
    <motion.section
      id="quote-request"
      data-testid="section-contact"
      initial={reducedMotion ? false : { opacity: 0, y: 14 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.15 }}
      transition={{ duration: 0.35 }}
      className="mx-auto max-w-5xl px-4 py-20 sm:px-6 lg:px-8"
    >
      <div className="overflow-hidden rounded-3xl border border-edge-subtle bg-surface-card shadow-lg shadow-slate-900/5">
        <div className="border-b border-edge-subtle bg-gradient-to-br from-brand-primary/8 via-surface-card to-brand-accent/8 px-6 py-8 sm:px-10">
          <div className="flex flex-col justify-between gap-5 md:flex-row md:items-center">
            <div className="text-start">
              <h2 className="text-2xl font-extrabold text-ink-primary sm:text-3xl">
                {isAr ? 'تواصل معنا أو اطلب عرض سعر مخصص' : 'Contact Our Team or Request a Quote'}
              </h2>
              <p className="mt-1.5 text-sm text-ink-secondary">
                {isAr
                  ? 'فريقنا في الرياض جاهز لمساعدتك في اختيار الحل الأنسب وتجهيز منشأتك.'
                  : 'Our specialists in Riyadh are ready to help tailor the right package for your business.'}
              </p>
            </div>

            <div
              role="tablist"
              className="inline-flex shrink-0 rounded-2xl border border-edge-subtle bg-surface-card p-1 shadow-xs"
            >
              <button
                type="button"
                role="tab"
                data-testid="tab-contact-form"
                aria-selected={activeTab === 'contact'}
                onClick={() => onChangeTab('contact')}
                className={`rounded-xl px-4 py-2 text-xs font-bold transition-all cursor-pointer sm:text-sm ${
                  activeTab === 'contact'
                    ? 'bg-brand-primary text-brand-primary-foreground shadow-xs'
                    : 'text-ink-secondary hover:text-ink-primary'
                }`}
              >
                {isAr ? 'تواصل مع المبيعات والدعم' : 'Sales & Support'}
              </button>
              <button
                type="button"
                role="tab"
                data-testid="tab-quote-form"
                aria-selected={activeTab === 'quote'}
                onClick={() => {
                  onChangeTab('quote');
                  setCreatedLead(null);
                }}
                className={`rounded-xl px-4 py-2 text-xs font-bold transition-all cursor-pointer sm:text-sm ${
                  activeTab === 'quote'
                    ? 'bg-brand-primary text-brand-primary-foreground shadow-xs'
                    : 'text-ink-secondary hover:text-ink-primary'
                }`}
              >
                {isAr ? 'اطلب عرض سعر مخصص' : 'Request Custom Quote'}
              </button>
            </div>
          </div>
        </div>

        <div className="p-6 sm:p-10">
          {activeTab === 'contact' ? (
            createdTicket ? (
              <div
                data-testid="contact-ticket-confirmation"
                className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-6 text-start"
              >
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  <div className="space-y-2">
                    <h3 className="text-lg font-extrabold text-ink-primary">
                      {isAr ? 'تم استلام طلبك بنجاح!' : 'Your request has been received!'}
                    </h3>
                    <p className="text-sm text-ink-secondary">
                      {isAr ? contactConfig.autoReplyAr : contactConfig.autoReplyEn}
                    </p>
                    <p className="text-sm text-ink-primary">
                      {isAr ? 'الرقم المرجعي للطلب:' : 'Reference Number:'}{' '}
                      <strong className="font-mono text-brand-primary tabular-nums">
                        {createdTicket.ticket_number}
                      </strong>
                    </p>
                    <button
                      type="button"
                      onClick={() => setCreatedTicket(null)}
                      className="mt-2 inline-flex h-9 items-center rounded-xl border border-edge-strong bg-surface-card px-4 text-xs font-bold text-ink-primary hover:bg-surface-muted cursor-pointer"
                    >
                      {isAr ? 'إرسال استفسار آخر' : 'Send Another Inquiry'}
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <form onSubmit={handleContactSubmit} className="grid grid-cols-1 gap-4 text-start md:grid-cols-2">
                <label className="flex flex-col gap-1.5 text-sm font-medium text-ink-primary">
                  <span>{isAr ? 'الاسم الكامل *' : 'Full Name *'}</span>
                  <input
                    required
                    type="text"
                    value={contactForm.requester_name}
                    onChange={(e) => setContactForm((p) => ({ ...p, requester_name: e.target.value }))}
                    placeholder={isAr ? 'مثال: عبدالله العتيبي' : 'e.g. Abdullah Al-Otaibi'}
                    className="h-11 rounded-xl border border-edge-strong bg-surface-canvas px-3.5 text-sm text-ink-primary outline-none transition-colors focus:border-brand-primary"
                  />
                </label>

                <label className="flex flex-col gap-1.5 text-sm font-medium text-ink-primary">
                  <span>{isAr ? 'البريد الإلكتروني *' : 'Work Email *'}</span>
                  <input
                    required
                    type="email"
                    value={contactForm.requester_email}
                    onChange={(e) => setContactForm((p) => ({ ...p, requester_email: e.target.value }))}
                    placeholder="name@company.sa"
                    className="h-11 rounded-xl border border-edge-strong bg-surface-canvas px-3.5 text-sm text-ink-primary outline-none transition-colors focus:border-brand-primary"
                  />
                </label>

                {contactConfig.meta.show_phone_field && (
                  <label className="flex flex-col gap-1.5 text-sm font-medium text-ink-primary">
                    <span>{isAr ? 'رقم الجوال' : 'Phone Number'}</span>
                    <input
                      type="tel"
                      value={contactForm.requester_phone}
                      onChange={(e) => setContactForm((p) => ({ ...p, requester_phone: e.target.value }))}
                      placeholder="+966 5X XXX XXXX"
                      className="h-11 rounded-xl border border-edge-strong bg-surface-canvas px-3.5 text-sm text-ink-primary outline-none transition-colors focus:border-brand-primary"
                    />
                  </label>
                )}

                {contactConfig.meta.show_company_field && (
                  <label className="flex flex-col gap-1.5 text-sm font-medium text-ink-primary">
                    <span>{isAr ? 'اسم المنشأة' : 'Company Name'}</span>
                    <input
                      type="text"
                      value={contactForm.requester_company}
                      onChange={(e) => setContactForm((p) => ({ ...p, requester_company: e.target.value }))}
                      placeholder={isAr ? 'مثال: شركة النخبة للتجارة' : 'e.g. Elite Retail Co.'}
                      className="h-11 rounded-xl border border-edge-strong bg-surface-canvas px-3.5 text-sm text-ink-primary outline-none transition-colors focus:border-brand-primary"
                    />
                  </label>
                )}

                <label className="flex flex-col gap-1.5 text-sm font-medium text-ink-primary">
                  <span>{isAr ? 'القسم المختص' : 'Department'}</span>
                  <StyledSelect
                    value={contactForm.department}
                    onChange={(e) =>
                      setContactForm((p) => ({
                        ...p,
                        department: e.target.value as typeof p.department,
                      }))
                    }
                  >
                    <option value="sales">{isAr ? 'المبيعات والباقات' : 'Sales & Plans'}</option>
                    <option value="accounting_support">{isAr ? 'الاستشارات المحاسبية والضريبية' : 'Accounting & Tax Advisory'}</option>
                    <option value="technical">{isAr ? 'المساعدة التقنية' : 'Technical Support'}</option>
                    <option value="billing">{isAr ? 'الاشتراكات والفواتير' : 'Billing & Subscriptions'}</option>
                    <option value="general">{isAr ? 'استفسار عام' : 'General Inquiry'}</option>
                  </StyledSelect>
                </label>

                <label className="flex flex-col gap-1.5 text-sm font-medium text-ink-primary">
                  <span>{isAr ? 'الموضوع *' : 'Subject *'}</span>
                  <input
                    required
                    type="text"
                    value={contactForm.subject}
                    onChange={(e) => setContactForm((p) => ({ ...p, subject: e.target.value }))}
                    placeholder={isAr ? 'كيف يمكننا مساعدتك؟' : 'How can we help you?'}
                    className="h-11 rounded-xl border border-edge-strong bg-surface-canvas px-3.5 text-sm text-ink-primary outline-none transition-colors focus:border-brand-primary"
                  />
                </label>

                <label className="flex flex-col gap-1.5 text-sm font-medium text-ink-primary md:col-span-2">
                  <span>{isAr ? 'تفاصيل الطلب *' : 'Message Details *'}</span>
                  <textarea
                    required
                    rows={4}
                    value={contactForm.message}
                    onChange={(e) => setContactForm((p) => ({ ...p, message: e.target.value }))}
                    placeholder={
                      isAr
                        ? 'أخبرنا عن نشاطك التجاري، عدد الفروع، والخدمات التي تحتاجها...'
                        : 'Tell us about your business, branch count, and goals...'
                    }
                    className="rounded-xl border border-edge-strong bg-surface-canvas p-3.5 text-sm text-ink-primary outline-none transition-colors focus:border-brand-primary"
                  />
                </label>

                <div className="flex justify-end pt-2 md:col-span-2">
                  <button
                    type="submit"
                    disabled={contactSubmitting}
                    className="inline-flex h-11 items-center gap-2 rounded-xl bg-brand-primary px-6 text-sm font-bold text-brand-primary-foreground shadow-sm transition-colors hover:bg-brand-primary-hover disabled:opacity-60 cursor-pointer"
                  >
                    <Send className="h-4 w-4" />
                    <span>
                      {contactSubmitting
                        ? isAr
                          ? 'جارٍ الإرسال...'
                          : 'Submitting...'
                        : isAr
                          ? 'إرسال الطلب'
                          : 'Send Inquiry'}
                    </span>
                  </button>
                </div>
              </form>
            )
          ) : createdLead ? (
            <div
              data-testid="quote-lead-confirmation"
              className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-6 text-start"
            >
              <div className="flex items-start gap-3">
                <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-emerald-600 dark:text-emerald-400" />
                <div className="space-y-2">
                  <h3 className="text-lg font-extrabold text-ink-primary">
                    {isAr ? 'تم استلام طلب عرض السعر بنجاح!' : 'Your quote request has been submitted!'}
                  </h3>
                  <p className="text-sm text-ink-secondary">
                    {isAr ? contactConfig.autoReplyAr : contactConfig.autoReplyEn}
                  </p>
                  <p className="text-sm text-ink-primary">
                    {isAr ? 'رقم طلب عرض السعر:' : 'Quote Reference:'}{' '}
                    <strong className="font-mono text-brand-primary tabular-nums">
                      {createdLead.lead_number}
                    </strong>
                  </p>
                  <button
                    type="button"
                    onClick={() => setCreatedLead(null)}
                    className="mt-2 inline-flex h-9 items-center rounded-xl border border-edge-strong bg-surface-card px-4 text-xs font-bold text-ink-primary hover:bg-surface-muted cursor-pointer"
                  >
                    {isAr ? 'تقديم طلب جديد' : 'Submit Another Quote'}
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <form onSubmit={handleQuoteSubmit} className="grid grid-cols-1 gap-4 text-start md:grid-cols-2">
              <label className="flex flex-col gap-1.5 text-sm font-medium text-ink-primary">
                <span>{isAr ? 'الاسم الكامل *' : 'Full Name *'}</span>
                <input
                  required
                  type="text"
                  value={quoteForm.name}
                  onChange={(e) => setQuoteForm((p) => ({ ...p, name: e.target.value }))}
                  placeholder={isAr ? 'مثال: سلطان الدوسري' : 'e.g. Sultan Al-Dosari'}
                  className="h-11 rounded-xl border border-edge-strong bg-surface-canvas px-3.5 text-sm text-ink-primary outline-none transition-colors focus:border-brand-primary"
                />
              </label>

              <label className="flex flex-col gap-1.5 text-sm font-medium text-ink-primary">
                <span>{isAr ? 'البريد الإلكتروني الرسمي *' : 'Business Email *'}</span>
                <input
                  required
                  type="email"
                  value={quoteForm.email}
                  onChange={(e) => setQuoteForm((p) => ({ ...p, email: e.target.value }))}
                  placeholder="owner@business.sa"
                  className="h-11 rounded-xl border border-edge-strong bg-surface-canvas px-3.5 text-sm text-ink-primary outline-none transition-colors focus:border-brand-primary"
                />
              </label>

              {contactConfig.meta.show_phone_field && (
                <label className="flex flex-col gap-1.5 text-sm font-medium text-ink-primary">
                  <span>{isAr ? 'رقم الجوال' : 'Phone Number'}</span>
                  <input
                    type="tel"
                    value={quoteForm.phone}
                    onChange={(e) => setQuoteForm((p) => ({ ...p, phone: e.target.value }))}
                    placeholder="+966 5X XXX XXXX"
                    className="h-11 rounded-xl border border-edge-strong bg-surface-canvas px-3.5 text-sm text-ink-primary outline-none transition-colors focus:border-brand-primary"
                  />
                </label>
              )}

              {contactConfig.meta.show_company_field && (
                <label className="flex flex-col gap-1.5 text-sm font-medium text-ink-primary">
                  <span>{isAr ? 'اسم المنشأة أو العلامة التجارية' : 'Company or Brand Name'}</span>
                  <input
                    type="text"
                    value={quoteForm.company_name}
                    onChange={(e) => setQuoteForm((p) => ({ ...p, company_name: e.target.value }))}
                    placeholder={isAr ? 'مثال: مجموعة الرياض للضيافة' : 'e.g. Riyadh Hospitality Group'}
                    className="h-11 rounded-xl border border-edge-strong bg-surface-canvas px-3.5 text-sm text-ink-primary outline-none transition-colors focus:border-brand-primary"
                  />
                </label>
              )}

              {contactConfig.meta.show_branches_field && (
                <label className="flex flex-col gap-1.5 text-sm font-medium text-ink-primary">
                  <span>{isAr ? 'عدد الفروع' : 'Number of Branches'}</span>
                  <input
                    type="number"
                    min={1}
                    max={5000}
                    value={quoteForm.branches_count}
                    onChange={(e) => setQuoteForm((p) => ({ ...p, branches_count: e.target.value }))}
                    className="h-11 rounded-xl border border-edge-strong bg-surface-canvas px-3.5 text-sm text-ink-primary tabular-nums outline-none transition-colors focus:border-brand-primary"
                  />
                </label>
              )}

              {contactConfig.meta.show_employees_field && (
                <label className="flex flex-col gap-1.5 text-sm font-medium text-ink-primary">
                  <span>{isAr ? 'حجم الفريق' : 'Team Size'}</span>
                  <StyledSelect
                    value={quoteForm.employees_count}
                    onChange={(e) => setQuoteForm((p) => ({ ...p, employees_count: e.target.value }))}
                  >
                    <option value="1-10">{isAr ? '1 إلى 10 موظفين' : '1–10 employees'}</option>
                    <option value="10-25">{isAr ? '10 إلى 25 موظفاً' : '10–25 employees'}</option>
                    <option value="25-50">{isAr ? '25 إلى 50 موظفاً' : '25–50 employees'}</option>
                    <option value="50+">{isAr ? 'أكثر من 50 موظفاً' : '50+ employees'}</option>
                  </StyledSelect>
                </label>
              )}

              {contactConfig.meta.show_plan_selector && (
                <label className="flex flex-col gap-1.5 text-sm font-medium text-ink-primary md:col-span-2">
                  <span>{isAr ? 'الباقة الأقرب لاحتياجك' : 'Preferred Plan'}</span>
                  <StyledSelect
                    value={selectedPlanId}
                    onChange={(e) => onChangeSelectedPlanId(e.target.value)}
                  >
                    {site.plans.map((plan) => (
                      <option key={plan.id} value={plan.id}>
                        {isAr ? plan.name_ar : plan.name_en}
                      </option>
                    ))}
                  </StyledSelect>
                </label>
              )}

              <label className="flex flex-col gap-1.5 text-sm font-medium text-ink-primary md:col-span-2">
                <span>{isAr ? 'متطلبات منشأتك *' : 'Your Requirements *'}</span>
                <textarea
                  required
                  rows={4}
                  value={quoteForm.message}
                  onChange={(e) => setQuoteForm((p) => ({ ...p, message: e.target.value }))}
                  placeholder={
                    isAr
                      ? 'اذكر عدد الفروع ونقاط البيع والمزايا المطلوبة لنعدّ لك عرض سعر دقيق...'
                      : 'Share your branch count, registers, and required workflows for an accurate quote...'
                  }
                  className="rounded-xl border border-edge-strong bg-surface-canvas p-3.5 text-sm text-ink-primary outline-none transition-colors focus:border-brand-primary"
                />
              </label>

              <div className="flex justify-end pt-2 md:col-span-2">
                <button
                  type="submit"
                  disabled={quoteSubmitting}
                  data-testid="submit-quote-btn"
                  className="inline-flex h-11 items-center gap-2 rounded-xl bg-brand-primary px-6 text-sm font-bold text-brand-primary-foreground shadow-sm transition-colors hover:bg-brand-primary-hover disabled:opacity-60 cursor-pointer"
                >
                  <Send className="h-4 w-4" />
                  <span>
                    {quoteSubmitting
                      ? isAr
                        ? 'جارٍ إرسال الطلب...'
                        : 'Sending Request...'
                      : isAr
                        ? 'إرسال طلب عرض السعر'
                        : 'Submit Quote Request'}
                  </span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </motion.section>
  );
}
