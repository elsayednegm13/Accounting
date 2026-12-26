import * as React from 'react';
import { AlertTriangle, CheckCircle2, Plus, Save, Trash2 } from 'lucide-react';
import { evaluateBrandColor, isValidHexColor } from '@accounting/shared';
import {
  Badge,
  Button,
  Grid,
  GridItem,
  Input,
  Label,
  notify,
  PageHeader,
  SectionCard,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Textarea,
  useAccountingUi,
} from '@accounting/ui';
import { ApiError, superAdminApi } from '../lib/api';

interface FaqItem {
  question_ar: string;
  answer_ar: string;
  question_en: string;
  answer_en: string;
}

interface ModuleItem {
  key: string;
  title_ar: string;
  description_ar: string;
  title_en: string;
  description_en: string;
}

export function CmsPage(): React.JSX.Element {
  const { direction, setBrandTheme } = useAccountingUi();
  const isAr = direction === 'rtl';

  const [loading, setLoading] = React.useState(true);
  const [saving, setSaving] = React.useState(false);

  const [branding, setBranding] = React.useState({
    name_ar: 'Accounting',
    tagline_ar: '',
    name_en: 'Accounting',
    tagline_en: '',
    logo_url: '',
    primary_color: '#0F766E',
    accent_color: '#0284C7',
    radius: '0.5rem',
  });

  const [hero, setHero] = React.useState({
    badge_ar: '',
    title_ar: '',
    subtitle_ar: '',
    primary_cta_ar: '',
    secondary_cta_ar: '',
    badge_en: '',
    title_en: '',
    subtitle_en: '',
    primary_cta_en: '',
    secondary_cta_en: '',
  });

  const [modules, setModules] = React.useState<ModuleItem[]>([]);
  const [faqs, setFaqs] = React.useState<FaqItem[]>([]);
  const [footer, setFooter] = React.useState({
    copyright_ar: '',
    address_ar: '',
    copyright_en: '',
    address_en: '',
    email: '',
    phone: '',
  });

  const loadCms = React.useCallback(async (): Promise<void> => {
    setLoading(true);
    try {
      const res = await superAdminApi.getCms();
      const s = res.settings;

      const b = s.branding;
      if (b) {
        const nextPrimary = String(b.meta?.primary_color ?? '#0F766E');
        const nextAccent = String(b.meta?.accent_color ?? '#0284C7');
        const nextRadius = String(b.meta?.radius ?? '0.5rem');
        setBranding({
          name_ar: String(b.value_ar?.platform_name ?? 'Accounting'),
          tagline_ar: String(b.value_ar?.tagline ?? ''),
          name_en: String(b.value_en?.platform_name ?? 'Accounting'),
          tagline_en: String(b.value_en?.tagline ?? ''),
          logo_url: String(b.meta?.logo_url ?? ''),
          primary_color: nextPrimary,
          accent_color: nextAccent,
          radius: nextRadius,
        });
      }

      const h = s.cms_hero;
      if (h) {
        setHero({
          badge_ar: String(h.value_ar?.badge ?? ''),
          title_ar: String(h.value_ar?.title ?? ''),
          subtitle_ar: String(h.value_ar?.subtitle ?? ''),
          primary_cta_ar: String(h.value_ar?.primary_cta ?? ''),
          secondary_cta_ar: String(h.value_ar?.secondary_cta ?? ''),
          badge_en: String(h.value_en?.badge ?? ''),
          title_en: String(h.value_en?.title ?? ''),
          subtitle_en: String(h.value_en?.subtitle ?? ''),
          primary_cta_en: String(h.value_en?.primary_cta ?? ''),
          secondary_cta_en: String(h.value_en?.secondary_cta ?? ''),
        });
      }

      const m = s.cms_modules;
      if (m) {
        const arItems = (Array.isArray(m.value_ar?.items) ? m.value_ar.items : []) as Array<Record<string, string>>;
        const enItems = (Array.isArray(m.value_en?.items) ? m.value_en.items : []) as Array<Record<string, string>>;
        const merged: ModuleItem[] = arItems.map((item, idx) => ({
          key: item.key ?? `mod-${idx}`,
          title_ar: item.title ?? '',
          description_ar: item.description ?? '',
          title_en: enItems[idx]?.title ?? '',
          description_en: enItems[idx]?.description ?? '',
        }));
        setModules(merged);
      }

      const f = s.cms_faq;
      if (f) {
        const arItems = (Array.isArray(f.value_ar?.items) ? f.value_ar.items : []) as Array<Record<string, string>>;
        const enItems = (Array.isArray(f.value_en?.items) ? f.value_en.items : []) as Array<Record<string, string>>;
        setFaqs(
          arItems.map((item, idx) => ({
            question_ar: item.question ?? '',
            answer_ar: item.answer ?? '',
            question_en: enItems[idx]?.question ?? '',
            answer_en: enItems[idx]?.answer ?? '',
          }))
        );
      }

      const ft = s.cms_footer;
      if (ft) {
        setFooter({
          copyright_ar: String(ft.value_ar?.copyright ?? ''),
          address_ar: String(ft.value_ar?.address ?? ''),
          copyright_en: String(ft.value_en?.copyright ?? ''),
          address_en: String(ft.value_en?.address ?? ''),
          email: String(ft.value_ar?.email ?? ft.value_en?.email ?? ''),
          phone: String(ft.value_ar?.phone ?? ft.value_en?.phone ?? ''),
        });
      }
    } catch (err) {
      notify.error(err instanceof Error ? err.message : 'Failed to load CMS');
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void loadCms();
  }, [loadCms]);

  const safePrimary = isValidHexColor(branding.primary_color) ? branding.primary_color : '#0F766E';
  const contrastEval = React.useMemo(() => evaluateBrandColor(safePrimary), [safePrimary]);

  const handleSaveAll = async (): Promise<void> => {
    setSaving(true);
    try {
      await superAdminApi.updateCms([
        {
          key: 'branding',
          group: 'branding',
          value_ar: { platform_name: branding.name_ar, tagline: branding.tagline_ar },
          value_en: { platform_name: branding.name_en, tagline: branding.tagline_en },
          meta: {
            primary_color: safePrimary,
            accent_color: branding.accent_color,
            logo_url: branding.logo_url || null,
            radius: branding.radius,
          },
        },
        {
          key: 'cms_hero',
          group: 'cms_hero',
          value_ar: {
            badge: hero.badge_ar,
            title: hero.title_ar,
            subtitle: hero.subtitle_ar,
            primary_cta: hero.primary_cta_ar,
            secondary_cta: hero.secondary_cta_ar,
          },
          value_en: {
            badge: hero.badge_en,
            title: hero.title_en,
            subtitle: hero.subtitle_en,
            primary_cta: hero.primary_cta_en,
            secondary_cta: hero.secondary_cta_en,
          },
        },
        {
          key: 'cms_modules',
          group: 'cms_modules',
          value_ar: {
            title: 'وحدات متكاملة تنمو مع نشاطك التجاري',
            items: modules.map((m) => ({ key: m.key, title: m.title_ar, description: m.description_ar })),
          },
          value_en: {
            title: 'Modular Architecture Built to Scale with Your Business',
            items: modules.map((m) => ({ key: m.key, title: m.title_en, description: m.description_en })),
          },
        },
        {
          key: 'cms_faq',
          group: 'cms_faq',
          value_ar: {
            title: 'الأسئلة الشائعة',
            items: faqs.map((q) => ({ question: q.question_ar, answer: q.answer_ar })),
          },
          value_en: {
            title: 'Frequently Asked Questions',
            items: faqs.map((q) => ({ question: q.question_en, answer: q.answer_en })),
          },
        },
        {
          key: 'cms_footer',
          group: 'cms_footer',
          value_ar: {
            copyright: footer.copyright_ar,
            address: footer.address_ar,
            email: footer.email,
            phone: footer.phone,
          },
          value_en: {
            copyright: footer.copyright_en,
            address: footer.address_en,
            email: footer.email,
            phone: footer.phone,
          },
        },
      ]);

      setBrandTheme({ primary: safePrimary, accent: branding.accent_color, radius: branding.radius });
      notify.success(
        isAr
          ? 'تم حفظ هوية المنصة ومحتوى الموقع التعريفي ونشر التغييرات فوراً'
          : 'Platform branding & website content published immediately'
      );
    } catch (err) {
      notify.error(err instanceof ApiError ? err.message : 'Failed to save CMS');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <PageHeader
        title={isAr ? 'محتوى الموقع والهوية البصرية' : 'Website Content & Branding'}
        subtitle={
          isAr
            ? 'تحكّم باسم المنصة وألوانها مع فحص التباين المقروء ومحتوى الموقع التعريفي ثنائي اللغة.'
            : 'Manage dynamic white-label branding with accessibility contrast checks and bilingual site content.'
        }
        actions={
          <Button onClick={() => void handleSaveAll()} loading={saving} disabled={loading}>
            <Save className="h-4 w-4" />
            {isAr ? 'حفظ ونشر التغييرات' : 'Save & Publish'}
          </Button>
        }
      />

      <Tabs defaultValue="branding">
        <TabsList>
          <TabsTrigger value="branding">{isAr ? 'الهوية والألوان' : 'Branding & Colors'}</TabsTrigger>
          <TabsTrigger value="hero">{isAr ? 'الواجهة الترحيبية' : 'Hero Section'}</TabsTrigger>
          <TabsTrigger value="modules">{isAr ? 'الوحدات' : 'Modules'}</TabsTrigger>
          <TabsTrigger value="faq">{isAr ? 'الأسئلة الشائعة والتذييل' : 'FAQ & Footer'}</TabsTrigger>
        </TabsList>

        <TabsContent value="branding">
          <SectionCard
            title={isAr ? 'الهوية البصرية وفحص وضوح التباين' : 'Visual Identity & Live Contrast Check'}
            headerAction={
              <Badge
                variant={
                  contrastEval.status === 'pass'
                    ? 'success'
                    : contrastEval.status === 'warning'
                      ? 'warning'
                      : 'danger'
                }
              >
                {contrastEval.status === 'pass' ? (
                  <CheckCircle2 className="h-3.5 w-3.5" />
                ) : (
                  <AlertTriangle className="h-3.5 w-3.5" />
                )}
                <span>
                  {isAr ? `نسبة التباين ${contrastEval.foregroundContrast}:1` : `Contrast ${contrastEval.level} (${contrastEval.foregroundContrast}:1)`}
                </span>
              </Badge>
            }
          >
            <Grid cols={12} gap="md">
              <GridItem colSpan={12} mdColSpan={6}>
                <Label className="mb-1">{isAr ? 'اسم المنصة (عربي)' : 'Platform Name (AR)'}</Label>
                <Input value={branding.name_ar} onChange={(e) => setBranding((p) => ({ ...p, name_ar: e.target.value }))} />
              </GridItem>
              <GridItem colSpan={12} mdColSpan={6}>
                <Label className="mb-1">{isAr ? 'اسم المنصة (إنجليزي)' : 'Platform Name (EN)'}</Label>
                <Input dir="ltr" value={branding.name_en} onChange={(e) => setBranding((p) => ({ ...p, name_en: e.target.value }))} />
              </GridItem>
              <GridItem colSpan={12} mdColSpan={6}>
                <Label className="mb-1">{isAr ? 'الشعار النصي (عربي)' : 'Tagline (AR)'}</Label>
                <Input value={branding.tagline_ar} onChange={(e) => setBranding((p) => ({ ...p, tagline_ar: e.target.value }))} />
              </GridItem>
              <GridItem colSpan={12} mdColSpan={6}>
                <Label className="mb-1">{isAr ? 'الشعار النصي (إنجليزي)' : 'Tagline (EN)'}</Label>
                <Input dir="ltr" value={branding.tagline_en} onChange={(e) => setBranding((p) => ({ ...p, tagline_en: e.target.value }))} />
              </GridItem>

              <GridItem colSpan={12} mdColSpan={4}>
                <Label className="mb-1">{isAr ? 'اللون الأساسي' : 'Primary Brand Color'}</Label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={safePrimary}
                    onChange={(e) => {
                      const hex = e.target.value;
                      setBranding((p) => ({ ...p, primary_color: hex }));
                      setBrandTheme({ primary: hex, accent: branding.accent_color, radius: branding.radius });
                    }}
                    className="h-9 w-12 cursor-pointer rounded-brand border border-edge-strong bg-transparent p-1"
                  />
                  <Input
                    dir="ltr"
                    value={branding.primary_color}
                    onChange={(e) => setBranding((p) => ({ ...p, primary_color: e.target.value }))}
                  />
                </div>
              </GridItem>

              <GridItem colSpan={12} mdColSpan={4}>
                <Label className="mb-1">{isAr ? 'اللون الثانوي' : 'Accent Color'}</Label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={isValidHexColor(branding.accent_color) ? branding.accent_color : '#0284C7'}
                    onChange={(e) => setBranding((p) => ({ ...p, accent_color: e.target.value }))}
                    className="h-9 w-12 cursor-pointer rounded-brand border border-edge-strong bg-transparent p-1"
                  />
                  <Input
                    dir="ltr"
                    value={branding.accent_color}
                    onChange={(e) => setBranding((p) => ({ ...p, accent_color: e.target.value }))}
                  />
                </div>
              </GridItem>

              <GridItem colSpan={12} mdColSpan={4}>
                <Label className="mb-1">{isAr ? 'رابط الشعار (اختياري)' : 'Logo URL (Optional)'}</Label>
                <Input
                  dir="ltr"
                  value={branding.logo_url}
                  onChange={(e) => setBranding((p) => ({ ...p, logo_url: e.target.value }))}
                  placeholder="https://cdn.domain.com/logo.svg"
                />
              </GridItem>

              {contrastEval.warnings.length > 0 && (
                <GridItem colSpan={12}>
                  <div className="flex flex-col gap-1.5 rounded-brand border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
                    {contrastEval.warnings.map((w) => (
                      <div key={w.code} className="flex items-start gap-2">
                        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                        <span>{isAr ? w.ar : w.en}</span>
                      </div>
                    ))}
                  </div>
                </GridItem>
              )}
            </Grid>
          </SectionCard>
        </TabsContent>

        <TabsContent value="hero">
          <SectionCard title={isAr ? 'محتوى الواجهة الترحيبية (ثنائي اللغة)' : 'Hero Section Content (AR / EN)'}>
            <Grid cols={12} gap="md">
              <GridItem colSpan={12} mdColSpan={6}>
                <Label className="mb-1">{isAr ? 'الشارة العلوية (عربي)' : 'Top Badge (Arabic)'}</Label>
                <Input value={hero.badge_ar} onChange={(e) => setHero((p) => ({ ...p, badge_ar: e.target.value }))} />
              </GridItem>
              <GridItem colSpan={12} mdColSpan={6}>
                <Label className="mb-1">{isAr ? 'الشارة العلوية (إنجليزي)' : 'Top Badge (English)'}</Label>
                <Input dir="ltr" value={hero.badge_en} onChange={(e) => setHero((p) => ({ ...p, badge_en: e.target.value }))} />
              </GridItem>
              <GridItem colSpan={12} mdColSpan={6}>
                <Label className="mb-1">{isAr ? 'العنوان الرئيسي (عربي)' : 'Main Headline (Arabic)'}</Label>
                <Input value={hero.title_ar} onChange={(e) => setHero((p) => ({ ...p, title_ar: e.target.value }))} />
              </GridItem>
              <GridItem colSpan={12} mdColSpan={6}>
                <Label className="mb-1">{isAr ? 'العنوان الرئيسي (إنجليزي)' : 'Main Headline (English)'}</Label>
                <Input dir="ltr" value={hero.title_en} onChange={(e) => setHero((p) => ({ ...p, title_en: e.target.value }))} />
              </GridItem>
              <GridItem colSpan={12} mdColSpan={6}>
                <Label className="mb-1">{isAr ? 'الوصف التعريفي (عربي)' : 'Subtitle (Arabic)'}</Label>
                <Textarea value={hero.subtitle_ar} onChange={(e) => setHero((p) => ({ ...p, subtitle_ar: e.target.value }))} />
              </GridItem>
              <GridItem colSpan={12} mdColSpan={6}>
                <Label className="mb-1">{isAr ? 'الوصف التعريفي (إنجليزي)' : 'Subtitle (English)'}</Label>
                <Textarea dir="ltr" value={hero.subtitle_en} onChange={(e) => setHero((p) => ({ ...p, subtitle_en: e.target.value }))} />
              </GridItem>
              <GridItem colSpan={12} mdColSpan={6}>
                <Label className="mb-1">{isAr ? 'زر الإجراء الرئيسي (عربي)' : 'Primary Button (Arabic)'}</Label>
                <Input value={hero.primary_cta_ar} onChange={(e) => setHero((p) => ({ ...p, primary_cta_ar: e.target.value }))} />
              </GridItem>
              <GridItem colSpan={12} mdColSpan={6}>
                <Label className="mb-1">{isAr ? 'زر الإجراء الرئيسي (إنجليزي)' : 'Primary Button (English)'}</Label>
                <Input dir="ltr" value={hero.primary_cta_en} onChange={(e) => setHero((p) => ({ ...p, primary_cta_en: e.target.value }))} />
              </GridItem>
            </Grid>
          </SectionCard>
        </TabsContent>

        <TabsContent value="modules">
          <SectionCard title={isAr ? 'وحدات المنصة المعروضة في الموقع' : 'Website Modules Showcase'}>
            <div className="flex flex-col gap-4">
              {modules.map((mod, idx) => (
                <div key={mod.key} className="rounded-brand border border-edge-subtle p-4">
                  <Grid cols={12} gap="sm">
                    <GridItem colSpan={12} mdColSpan={6}>
                      <Label className="mb-1">{isAr ? 'العنوان (عربي)' : 'Title (Arabic)'}</Label>
                      <Input
                        value={mod.title_ar}
                        onChange={(e) =>
                          setModules((prev) =>
                            prev.map((m, i) => (i === idx ? { ...m, title_ar: e.target.value } : m))
                          )
                        }
                      />
                    </GridItem>
                    <GridItem colSpan={12} mdColSpan={6}>
                      <Label className="mb-1">{isAr ? 'العنوان (إنجليزي)' : 'Title (English)'}</Label>
                      <Input
                        dir="ltr"
                        value={mod.title_en}
                        onChange={(e) =>
                          setModules((prev) =>
                            prev.map((m, i) => (i === idx ? { ...m, title_en: e.target.value } : m))
                          )
                        }
                      />
                    </GridItem>
                    <GridItem colSpan={12} mdColSpan={6}>
                      <Label className="mb-1">{isAr ? 'الوصف (عربي)' : 'Description (Arabic)'}</Label>
                      <Textarea
                        value={mod.description_ar}
                        onChange={(e) =>
                          setModules((prev) =>
                            prev.map((m, i) => (i === idx ? { ...m, description_ar: e.target.value } : m))
                          )
                        }
                      />
                    </GridItem>
                    <GridItem colSpan={12} mdColSpan={6}>
                      <Label className="mb-1">{isAr ? 'الوصف (إنجليزي)' : 'Description (English)'}</Label>
                      <Textarea
                        dir="ltr"
                        value={mod.description_en}
                        onChange={(e) =>
                          setModules((prev) =>
                            prev.map((m, i) => (i === idx ? { ...m, description_en: e.target.value } : m))
                          )
                        }
                      />
                    </GridItem>
                  </Grid>
                </div>
              ))}
            </div>
          </SectionCard>
        </TabsContent>

        <TabsContent value="faq">
          <div className="flex flex-col gap-6">
            <SectionCard
              title={isAr ? 'الأسئلة الشائعة' : 'Frequently Asked Questions'}
              headerAction={
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    setFaqs((prev) => [
                      ...prev,
                      { question_ar: '', answer_ar: '', question_en: '', answer_en: '' },
                    ])
                  }
                >
                  <Plus className="h-3.5 w-3.5" />
                  {isAr ? 'إضافة سؤال' : 'Add FAQ'}
                </Button>
              }
            >
              <div className="flex flex-col gap-4">
                {faqs.map((faq, idx) => (
                  <div key={`faq-${idx}`} className="rounded-brand border border-edge-subtle p-4">
                    <div className="mb-2 flex justify-end">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setFaqs((prev) => prev.filter((_, i) => i !== idx))}
                      >
                        <Trash2 className="h-3.5 w-3.5 text-red-600" />
                      </Button>
                    </div>
                    <Grid cols={12} gap="sm">
                      <GridItem colSpan={12} mdColSpan={6}>
                        <Label className="mb-1">{isAr ? 'السؤال (عربي)' : 'Question (Arabic)'}</Label>
                        <Input
                          value={faq.question_ar}
                          onChange={(e) =>
                            setFaqs((prev) =>
                              prev.map((q, i) => (i === idx ? { ...q, question_ar: e.target.value } : q))
                            )
                          }
                        />
                      </GridItem>
                      <GridItem colSpan={12} mdColSpan={6}>
                        <Label className="mb-1">{isAr ? 'السؤال (إنجليزي)' : 'Question (English)'}</Label>
                        <Input
                          dir="ltr"
                          value={faq.question_en}
                          onChange={(e) =>
                            setFaqs((prev) =>
                              prev.map((q, i) => (i === idx ? { ...q, question_en: e.target.value } : q))
                            )
                          }
                        />
                      </GridItem>
                      <GridItem colSpan={12} mdColSpan={6}>
                        <Label className="mb-1">{isAr ? 'الإجابة (عربي)' : 'Answer (Arabic)'}</Label>
                        <Textarea
                          value={faq.answer_ar}
                          onChange={(e) =>
                            setFaqs((prev) =>
                              prev.map((q, i) => (i === idx ? { ...q, answer_ar: e.target.value } : q))
                            )
                          }
                        />
                      </GridItem>
                      <GridItem colSpan={12} mdColSpan={6}>
                        <Label className="mb-1">{isAr ? 'الإجابة (إنجليزي)' : 'Answer (English)'}</Label>
                        <Textarea
                          dir="ltr"
                          value={faq.answer_en}
                          onChange={(e) =>
                            setFaqs((prev) =>
                              prev.map((q, i) => (i === idx ? { ...q, answer_en: e.target.value } : q))
                            )
                          }
                        />
                      </GridItem>
                    </Grid>
                  </div>
                ))}
              </div>
            </SectionCard>

            <SectionCard title={isAr ? 'بيانات التذييل والتواصل' : 'Footer & Contact Details'}>
              <Grid cols={12} gap="md">
                <GridItem colSpan={12} mdColSpan={6}>
                  <Label className="mb-1">{isAr ? 'حقوق النشر (عربي)' : 'Copyright (Arabic)'}</Label>
                  <Input value={footer.copyright_ar} onChange={(e) => setFooter((p) => ({ ...p, copyright_ar: e.target.value }))} />
                </GridItem>
                <GridItem colSpan={12} mdColSpan={6}>
                  <Label className="mb-1">{isAr ? 'حقوق النشر (إنجليزي)' : 'Copyright (English)'}</Label>
                  <Input dir="ltr" value={footer.copyright_en} onChange={(e) => setFooter((p) => ({ ...p, copyright_en: e.target.value }))} />
                </GridItem>
                <GridItem colSpan={12} mdColSpan={6}>
                  <Label className="mb-1">{isAr ? 'البريد الإلكتروني' : 'Support Email'}</Label>
                  <Input dir="ltr" value={footer.email} onChange={(e) => setFooter((p) => ({ ...p, email: e.target.value }))} />
                </GridItem>
                <GridItem colSpan={12} mdColSpan={6}>
                  <Label className="mb-1">{isAr ? 'الهاتف' : 'Phone'}</Label>
                  <Input dir="ltr" value={footer.phone} onChange={(e) => setFooter((p) => ({ ...p, phone: e.target.value }))} />
                </GridItem>
              </Grid>
            </SectionCard>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  );
}
