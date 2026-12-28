import * as React from 'react';
import { Plus, Trash2 } from 'lucide-react';
import {
  Button,
  FormField,
  Grid,
  GridItem,
  Input,
  SectionCard,
  SwitchCard,
  Textarea,
} from '@accounting/ui';
import type {
  CmsContactConfigDraft,
  CmsFaqItem,
  CmsFeatureItem,
  CmsFooterDraft,
  CmsHeroDraft,
  CmsModuleItem,
} from './types';

export interface ContentEditorTabProps {
  isAr: boolean;
  hero: CmsHeroDraft;
  featuresTitleAr: string;
  featuresTitleEn: string;
  features: CmsFeatureItem[];
  modulesTitleAr: string;
  modulesTitleEn: string;
  modules: CmsModuleItem[];
  faqs: CmsFaqItem[];
  footer: CmsFooterDraft;
  contactConfig: CmsContactConfigDraft;
  onChangeHero: React.Dispatch<React.SetStateAction<CmsHeroDraft>>;
  onChangeFeaturesTitleAr: (v: string) => void;
  onChangeFeaturesTitleEn: (v: string) => void;
  onChangeFeatures: React.Dispatch<React.SetStateAction<CmsFeatureItem[]>>;
  onChangeModulesTitleAr: (v: string) => void;
  onChangeModulesTitleEn: (v: string) => void;
  onChangeModules: React.Dispatch<React.SetStateAction<CmsModuleItem[]>>;
  onChangeFaqs: React.Dispatch<React.SetStateAction<CmsFaqItem[]>>;
  onChangeFooter: React.Dispatch<React.SetStateAction<CmsFooterDraft>>;
  onChangeContactConfig: React.Dispatch<React.SetStateAction<CmsContactConfigDraft>>;
}

export function ContentEditorTab({
  isAr,
  hero,
  featuresTitleAr,
  featuresTitleEn,
  features,
  modulesTitleAr,
  modulesTitleEn,
  modules,
  faqs,
  footer,
  contactConfig,
  onChangeHero,
  onChangeFeaturesTitleAr,
  onChangeFeaturesTitleEn,
  onChangeFeatures,
  onChangeModulesTitleAr,
  onChangeModulesTitleEn,
  onChangeModules,
  onChangeFaqs,
  onChangeFooter,
  onChangeContactConfig,
}: ContentEditorTabProps): React.JSX.Element {
  const maxHighlights = Math.max(hero.highlights_ar.length, hero.highlights_en.length, 3);

  const updateHighlight = (lang: 'ar' | 'en', index: number, value: string): void => {
    onChangeHero((prev) => {
      const key = lang === 'ar' ? 'highlights_ar' : 'highlights_en';
      const next = [...prev[key]];
      while (next.length <= index) {
        next.push('');
      }
      next[index] = value;
      return { ...prev, [key]: next };
    });
  };

  return (
    <div className="flex flex-col gap-6">
      {/* 1. Hero Content + Preserved Highlights */}
      <SectionCard
        title={isAr ? 'نصوص الغلاف الرئيسي ونقاط التميز' : 'Hero Headline & Highlights'}
        description={
          isAr
            ? 'تحرير العناوين والأزرار ونقاط الثقة الثلاثة الظاهرة في واجهة الموقع الرئيسية.'
            : 'Customize hero copy, call-to-action buttons, and the key trust highlights.'
        }
      >
        <Grid cols={12} gap="md">
          <GridItem colSpan={12} mdColSpan={6}>
            <FormField htmlFor="cms-hero-badge-ar" label={isAr ? 'الشارة العلوية (عربي)' : 'Top Badge (Arabic)'}>
              <Input
                id="cms-hero-badge-ar"
                value={hero.badge_ar}
                onChange={(e) => onChangeHero((p) => ({ ...p, badge_ar: e.target.value }))}
              />
            </FormField>
          </GridItem>
          <GridItem colSpan={12} mdColSpan={6}>
            <FormField htmlFor="cms-hero-badge-en" label={isAr ? 'الشارة العلوية (إنجليزي)' : 'Top Badge (English)'}>
              <Input
                id="cms-hero-badge-en"
                dir="ltr"
                value={hero.badge_en}
                onChange={(e) => onChangeHero((p) => ({ ...p, badge_en: e.target.value }))}
              />
            </FormField>
          </GridItem>
          <GridItem colSpan={12} mdColSpan={6}>
            <FormField htmlFor="cms-hero-title-ar" label={isAr ? 'العنوان الرئيسي (عربي)' : 'Main Headline (Arabic)'}>
              <Input
                id="cms-hero-title-ar"
                value={hero.title_ar}
                onChange={(e) => onChangeHero((p) => ({ ...p, title_ar: e.target.value }))}
              />
            </FormField>
          </GridItem>
          <GridItem colSpan={12} mdColSpan={6}>
            <FormField htmlFor="cms-hero-title-en" label={isAr ? 'العنوان الرئيسي (إنجليزي)' : 'Main Headline (English)'}>
              <Input
                id="cms-hero-title-en"
                dir="ltr"
                value={hero.title_en}
                onChange={(e) => onChangeHero((p) => ({ ...p, title_en: e.target.value }))}
              />
            </FormField>
          </GridItem>
          <GridItem colSpan={12} mdColSpan={6}>
            <FormField htmlFor="cms-hero-sub-ar" label={isAr ? 'الوصف التعريفي (عربي)' : 'Subtitle (Arabic)'}>
              <Textarea
                id="cms-hero-sub-ar"
                rows={3}
                value={hero.subtitle_ar}
                onChange={(e) => onChangeHero((p) => ({ ...p, subtitle_ar: e.target.value }))}
              />
            </FormField>
          </GridItem>
          <GridItem colSpan={12} mdColSpan={6}>
            <FormField htmlFor="cms-hero-sub-en" label={isAr ? 'الوصف التعريفي (إنجليزي)' : 'Subtitle (English)'}>
              <Textarea
                id="cms-hero-sub-en"
                dir="ltr"
                rows={3}
                value={hero.subtitle_en}
                onChange={(e) => onChangeHero((p) => ({ ...p, subtitle_en: e.target.value }))}
              />
            </FormField>
          </GridItem>
          <GridItem colSpan={12} mdColSpan={6}>
            <FormField htmlFor="cms-hero-cta1-ar" label={isAr ? 'زر الإجراء الرئيسي (عربي)' : 'Primary Button (Arabic)'}>
              <Input
                id="cms-hero-cta1-ar"
                value={hero.primary_cta_ar}
                onChange={(e) => onChangeHero((p) => ({ ...p, primary_cta_ar: e.target.value }))}
              />
            </FormField>
          </GridItem>
          <GridItem colSpan={12} mdColSpan={6}>
            <FormField htmlFor="cms-hero-cta1-en" label={isAr ? 'زر الإجراء الرئيسي (إنجليزي)' : 'Primary Button (English)'}>
              <Input
                id="cms-hero-cta1-en"
                dir="ltr"
                value={hero.primary_cta_en}
                onChange={(e) => onChangeHero((p) => ({ ...p, primary_cta_en: e.target.value }))}
              />
            </FormField>
          </GridItem>
          <GridItem colSpan={12} mdColSpan={6}>
            <FormField htmlFor="cms-hero-cta2-ar" label={isAr ? 'زر الإجراء الثانوي (عربي)' : 'Secondary Button (Arabic)'}>
              <Input
                id="cms-hero-cta2-ar"
                value={hero.secondary_cta_ar}
                onChange={(e) => onChangeHero((p) => ({ ...p, secondary_cta_ar: e.target.value }))}
              />
            </FormField>
          </GridItem>
          <GridItem colSpan={12} mdColSpan={6}>
            <FormField htmlFor="cms-hero-cta2-en" label={isAr ? 'زر الإجراء الثانوي (إنجليزي)' : 'Secondary Button (English)'}>
              <Input
                id="cms-hero-cta2-en"
                dir="ltr"
                value={hero.secondary_cta_en}
                onChange={(e) => onChangeHero((p) => ({ ...p, secondary_cta_en: e.target.value }))}
              />
            </FormField>
          </GridItem>
        </Grid>

        {/* Hero Highlights */}
        <div className="mt-5 border-t border-edge-subtle pt-5">
          <div className="mb-3 flex items-center justify-between">
            <h4 className="text-sm font-bold text-ink-primary">
              {isAr ? 'نقاط التميز أسفل الغلاف الرئيسي' : 'Hero Trust Highlights'}
            </h4>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() =>
                onChangeHero((p) => ({
                  ...p,
                  highlights_ar: [...p.highlights_ar, ''],
                  highlights_en: [...p.highlights_en, ''],
                }))
              }
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{isAr ? 'إضافة نقطة' : 'Add Highlight'}</span>
            </Button>
          </div>
          <div className="flex flex-col gap-3">
            {Array.from({ length: maxHighlights }).map((_, idx) => (
              <Grid key={`hl-${idx}`} cols={12} gap="sm">
                <GridItem colSpan={12} mdColSpan={6}>
                  <Input
                    aria-label={isAr ? `نقطة التميز ${idx + 1} (عربي)` : `Highlight ${idx + 1} (Arabic)`}
                    placeholder={isAr ? `نقطة التميز ${idx + 1} بالعربية` : `Arabic highlight ${idx + 1}`}
                    value={hero.highlights_ar[idx] ?? ''}
                    onChange={(e) => updateHighlight('ar', idx, e.target.value)}
                  />
                </GridItem>
                <GridItem colSpan={12} mdColSpan={6}>
                  <Input
                    dir="ltr"
                    aria-label={isAr ? `نقطة التميز ${idx + 1} (إنجليزي)` : `Highlight ${idx + 1} (English)`}
                    placeholder={`English highlight ${idx + 1}`}
                    value={hero.highlights_en[idx] ?? ''}
                    onChange={(e) => updateHighlight('en', idx, e.target.value)}
                  />
                </GridItem>
              </Grid>
            ))}
          </div>
        </div>
      </SectionCard>

      {/* 2. Features Showcase */}
      <SectionCard
        title={isAr ? 'المزايا التجارية الرئيسية' : 'Commercial Capabilities'}
        headerAction={
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() =>
              onChangeFeatures((prev) => [
                ...prev,
                { title_ar: '', description_ar: '', title_en: '', description_en: '' },
              ])
            }
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{isAr ? 'إضافة ميزة' : 'Add Capability'}</span>
          </Button>
        }
      >
        <Grid cols={12} gap="md" className="mb-4">
          <GridItem colSpan={12} mdColSpan={6}>
            <FormField htmlFor="cms-feat-title-ar" label={isAr ? 'عنوان القسم (عربي)' : 'Section Heading (Arabic)'}>
              <Input
                id="cms-feat-title-ar"
                value={featuresTitleAr}
                onChange={(e) => onChangeFeaturesTitleAr(e.target.value)}
              />
            </FormField>
          </GridItem>
          <GridItem colSpan={12} mdColSpan={6}>
            <FormField htmlFor="cms-feat-title-en" label={isAr ? 'عنوان القسم (إنجليزي)' : 'Section Heading (English)'}>
              <Input
                id="cms-feat-title-en"
                dir="ltr"
                value={featuresTitleEn}
                onChange={(e) => onChangeFeaturesTitleEn(e.target.value)}
              />
            </FormField>
          </GridItem>
        </Grid>

        <div className="flex flex-col gap-4">
          {features.map((feat, idx) => (
            <div key={`feat-${idx}`} className="rounded-xl border border-edge-subtle p-4">
              <div className="mb-2 flex justify-end">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => onChangeFeatures((prev) => prev.filter((_, i) => i !== idx))}
                >
                  <Trash2 className="h-3.5 w-3.5 text-red-600" />
                </Button>
              </div>
              <Grid cols={12} gap="sm">
                <GridItem colSpan={12} mdColSpan={6}>
                  <FormField label={isAr ? 'العنوان (عربي)' : 'Title (Arabic)'}>
                    <Input
                      value={feat.title_ar}
                      onChange={(e) =>
                        onChangeFeatures((prev) =>
                          prev.map((f, i) => (i === idx ? { ...f, title_ar: e.target.value } : f))
                        )
                      }
                    />
                  </FormField>
                </GridItem>
                <GridItem colSpan={12} mdColSpan={6}>
                  <FormField label={isAr ? 'العنوان (إنجليزي)' : 'Title (English)'}>
                    <Input
                      dir="ltr"
                      value={feat.title_en}
                      onChange={(e) =>
                        onChangeFeatures((prev) =>
                          prev.map((f, i) => (i === idx ? { ...f, title_en: e.target.value } : f))
                        )
                      }
                    />
                  </FormField>
                </GridItem>
                <GridItem colSpan={12} mdColSpan={6}>
                  <FormField label={isAr ? 'الوصف (عربي)' : 'Description (Arabic)'}>
                    <Textarea
                      rows={2}
                      value={feat.description_ar}
                      onChange={(e) =>
                        onChangeFeatures((prev) =>
                          prev.map((f, i) => (i === idx ? { ...f, description_ar: e.target.value } : f))
                        )
                      }
                    />
                  </FormField>
                </GridItem>
                <GridItem colSpan={12} mdColSpan={6}>
                  <FormField label={isAr ? 'الوصف (إنجليزي)' : 'Description (English)'}>
                    <Textarea
                      dir="ltr"
                      rows={2}
                      value={feat.description_en}
                      onChange={(e) =>
                        onChangeFeatures((prev) =>
                          prev.map((f, i) => (i === idx ? { ...f, description_en: e.target.value } : f))
                        )
                      }
                    />
                  </FormField>
                </GridItem>
              </Grid>
            </div>
          ))}
        </div>
      </SectionCard>

      {/* 3. Modules Showcase */}
      <SectionCard title={isAr ? 'وحدات المنصة المعروضة في الموقع' : 'Website Modules Showcase'}>
        <Grid cols={12} gap="md" className="mb-4">
          <GridItem colSpan={12} mdColSpan={6}>
            <FormField htmlFor="cms-mod-title-ar" label={isAr ? 'عنوان القسم (عربي)' : 'Section Heading (Arabic)'}>
              <Input
                id="cms-mod-title-ar"
                value={modulesTitleAr}
                onChange={(e) => onChangeModulesTitleAr(e.target.value)}
              />
            </FormField>
          </GridItem>
          <GridItem colSpan={12} mdColSpan={6}>
            <FormField htmlFor="cms-mod-title-en" label={isAr ? 'عنوان القسم (إنجليزي)' : 'Section Heading (English)'}>
              <Input
                id="cms-mod-title-en"
                dir="ltr"
                value={modulesTitleEn}
                onChange={(e) => onChangeModulesTitleEn(e.target.value)}
              />
            </FormField>
          </GridItem>
        </Grid>

        <div className="flex flex-col gap-4">
          {modules.map((mod, idx) => (
            <div key={mod.key} className="rounded-xl border border-edge-subtle p-4">
              <Grid cols={12} gap="sm">
                <GridItem colSpan={12} mdColSpan={6}>
                  <FormField label={isAr ? 'العنوان (عربي)' : 'Title (Arabic)'}>
                    <Input
                      value={mod.title_ar}
                      onChange={(e) =>
                        onChangeModules((prev) =>
                          prev.map((m, i) => (i === idx ? { ...m, title_ar: e.target.value } : m))
                        )
                      }
                    />
                  </FormField>
                </GridItem>
                <GridItem colSpan={12} mdColSpan={6}>
                  <FormField label={isAr ? 'العنوان (إنجليزي)' : 'Title (English)'}>
                    <Input
                      dir="ltr"
                      value={mod.title_en}
                      onChange={(e) =>
                        onChangeModules((prev) =>
                          prev.map((m, i) => (i === idx ? { ...m, title_en: e.target.value } : m))
                        )
                      }
                    />
                  </FormField>
                </GridItem>
                <GridItem colSpan={12} mdColSpan={6}>
                  <FormField label={isAr ? 'الوصف (عربي)' : 'Description (Arabic)'}>
                    <Textarea
                      rows={2}
                      value={mod.description_ar}
                      onChange={(e) =>
                        onChangeModules((prev) =>
                          prev.map((m, i) => (i === idx ? { ...m, description_ar: e.target.value } : m))
                        )
                      }
                    />
                  </FormField>
                </GridItem>
                <GridItem colSpan={12} mdColSpan={6}>
                  <FormField label={isAr ? 'الوصف (إنجليزي)' : 'Description (English)'}>
                    <Textarea
                      dir="ltr"
                      rows={2}
                      value={mod.description_en}
                      onChange={(e) =>
                        onChangeModules((prev) =>
                          prev.map((m, i) => (i === idx ? { ...m, description_en: e.target.value } : m))
                        )
                      }
                    />
                  </FormField>
                </GridItem>
              </Grid>
            </div>
          ))}
        </div>
      </SectionCard>

      {/* 4. FAQs */}
      <SectionCard
        title={isAr ? 'الأسئلة الشائعة' : 'Frequently Asked Questions'}
        headerAction={
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() =>
              onChangeFaqs((prev) => [
                ...prev,
                { question_ar: '', answer_ar: '', question_en: '', answer_en: '' },
              ])
            }
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{isAr ? 'إضافة سؤال' : 'Add FAQ'}</span>
          </Button>
        }
      >
        <div className="flex flex-col gap-4">
          {faqs.map((faq, idx) => (
            <div key={`faq-${idx}`} className="rounded-xl border border-edge-subtle p-4">
              <div className="mb-2 flex justify-end">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => onChangeFaqs((prev) => prev.filter((_, i) => i !== idx))}
                >
                  <Trash2 className="h-3.5 w-3.5 text-red-600" />
                </Button>
              </div>
              <Grid cols={12} gap="sm">
                <GridItem colSpan={12} mdColSpan={6}>
                  <FormField label={isAr ? 'السؤال (عربي)' : 'Question (Arabic)'}>
                    <Input
                      value={faq.question_ar}
                      onChange={(e) =>
                        onChangeFaqs((prev) =>
                          prev.map((q, i) => (i === idx ? { ...q, question_ar: e.target.value } : q))
                        )
                      }
                    />
                  </FormField>
                </GridItem>
                <GridItem colSpan={12} mdColSpan={6}>
                  <FormField label={isAr ? 'السؤال (إنجليزي)' : 'Question (English)'}>
                    <Input
                      dir="ltr"
                      value={faq.question_en}
                      onChange={(e) =>
                        onChangeFaqs((prev) =>
                          prev.map((q, i) => (i === idx ? { ...q, question_en: e.target.value } : q))
                        )
                      }
                    />
                  </FormField>
                </GridItem>
                <GridItem colSpan={12} mdColSpan={6}>
                  <FormField label={isAr ? 'الإجابة (عربي)' : 'Answer (Arabic)'}>
                    <Textarea
                      rows={2}
                      value={faq.answer_ar}
                      onChange={(e) =>
                        onChangeFaqs((prev) =>
                          prev.map((q, i) => (i === idx ? { ...q, answer_ar: e.target.value } : q))
                        )
                      }
                    />
                  </FormField>
                </GridItem>
                <GridItem colSpan={12} mdColSpan={6}>
                  <FormField label={isAr ? 'الإجابة (إنجليزي)' : 'Answer (English)'}>
                    <Textarea
                      dir="ltr"
                      rows={2}
                      value={faq.answer_en}
                      onChange={(e) =>
                        onChangeFaqs((prev) =>
                          prev.map((q, i) => (i === idx ? { ...q, answer_en: e.target.value } : q))
                        )
                      }
                    />
                  </FormField>
                </GridItem>
              </Grid>
            </div>
          ))}
        </div>
      </SectionCard>

      {/* 5. Footer & Contact Form Settings */}
      <SectionCard title={isAr ? 'بيانات التذييل وإعدادات نموذج التواصل' : 'Footer & Contact Form Configuration'}>
        <Grid cols={12} gap="md">
          <GridItem colSpan={12} mdColSpan={6}>
            <FormField label={isAr ? 'حقوق النشر (عربي)' : 'Copyright (Arabic)'}>
              <Input
                value={footer.copyright_ar}
                onChange={(e) => onChangeFooter((p) => ({ ...p, copyright_ar: e.target.value }))}
              />
            </FormField>
          </GridItem>
          <GridItem colSpan={12} mdColSpan={6}>
            <FormField label={isAr ? 'حقوق النشر (إنجليزي)' : 'Copyright (English)'}>
              <Input
                dir="ltr"
                value={footer.copyright_en}
                onChange={(e) => onChangeFooter((p) => ({ ...p, copyright_en: e.target.value }))}
              />
            </FormField>
          </GridItem>
          <GridItem colSpan={12} mdColSpan={6}>
            <FormField label={isAr ? 'العنوان (عربي)' : 'Address (Arabic)'}>
              <Input
                value={footer.address_ar}
                onChange={(e) => onChangeFooter((p) => ({ ...p, address_ar: e.target.value }))}
              />
            </FormField>
          </GridItem>
          <GridItem colSpan={12} mdColSpan={6}>
            <FormField label={isAr ? 'العنوان (إنجليزي)' : 'Address (English)'}>
              <Input
                dir="ltr"
                value={footer.address_en}
                onChange={(e) => onChangeFooter((p) => ({ ...p, address_en: e.target.value }))}
              />
            </FormField>
          </GridItem>
          <GridItem colSpan={12} mdColSpan={4}>
            <FormField label={isAr ? 'البريد الإلكتروني للعرض' : 'Public Support Email'}>
              <Input
                dir="ltr"
                value={footer.email}
                onChange={(e) => onChangeFooter((p) => ({ ...p, email: e.target.value }))}
              />
            </FormField>
          </GridItem>
          <GridItem colSpan={12} mdColSpan={4}>
            <FormField label={isAr ? 'رقم الهاتف' : 'Public Phone'}>
              <Input
                dir="ltr"
                value={footer.phone}
                onChange={(e) => onChangeFooter((p) => ({ ...p, phone: e.target.value }))}
              />
            </FormField>
          </GridItem>
          <GridItem colSpan={12} mdColSpan={4}>
            <FormField label={isAr ? 'بريد استقبال إشعارات الطلبات' : 'Lead Notification Email'}>
              <Input
                dir="ltr"
                value={contactConfig.notification_email}
                onChange={(e) =>
                  onChangeContactConfig((p) => ({ ...p, notification_email: e.target.value }))
                }
              />
            </FormField>
          </GridItem>
          <GridItem colSpan={12} mdColSpan={6}>
            <FormField label={isAr ? 'رسالة الرد التلقائي (عربي)' : 'Auto-Reply Message (Arabic)'}>
              <Textarea
                rows={2}
                value={contactConfig.auto_reply_ar}
                onChange={(e) =>
                  onChangeContactConfig((p) => ({ ...p, auto_reply_ar: e.target.value }))
                }
              />
            </FormField>
          </GridItem>
          <GridItem colSpan={12} mdColSpan={6}>
            <FormField label={isAr ? 'رسالة الرد التلقائي (إنجليزي)' : 'Auto-Reply Message (English)'}>
              <Textarea
                dir="ltr"
                rows={2}
                value={contactConfig.auto_reply_en}
                onChange={(e) =>
                  onChangeContactConfig((p) => ({ ...p, auto_reply_en: e.target.value }))
                }
              />
            </FormField>
          </GridItem>

          <GridItem colSpan={12} mdColSpan={4}>
            <SwitchCard
              title={isAr ? 'حقل اسم المنشأة' : 'Company Name Field'}
              checked={contactConfig.show_company_field}
              onCheckedChange={(v) => onChangeContactConfig((p) => ({ ...p, show_company_field: v }))}
            />
          </GridItem>
          <GridItem colSpan={12} mdColSpan={4}>
            <SwitchCard
              title={isAr ? 'حقل رقم الجوال' : 'Phone Number Field'}
              checked={contactConfig.show_phone_field}
              onCheckedChange={(v) => onChangeContactConfig((p) => ({ ...p, show_phone_field: v }))}
            />
          </GridItem>
          <GridItem colSpan={12} mdColSpan={4}>
            <SwitchCard
              title={isAr ? 'حقل عدد الفروع' : 'Branches Count Field'}
              checked={contactConfig.show_branches_field}
              onCheckedChange={(v) => onChangeContactConfig((p) => ({ ...p, show_branches_field: v }))}
            />
          </GridItem>
          <GridItem colSpan={12} mdColSpan={6}>
            <SwitchCard
              title={isAr ? 'حقل حجم الفريق' : 'Team Size Field'}
              checked={contactConfig.show_employees_field}
              onCheckedChange={(v) => onChangeContactConfig((p) => ({ ...p, show_employees_field: v }))}
            />
          </GridItem>
          <GridItem colSpan={12} mdColSpan={6}>
            <SwitchCard
              title={isAr ? 'قائمة اختيار الباقة المقترحة' : 'Preferred Plan Selector'}
              checked={contactConfig.show_plan_selector}
              onCheckedChange={(v) => onChangeContactConfig((p) => ({ ...p, show_plan_selector: v }))}
            />
          </GridItem>
        </Grid>
      </SectionCard>
    </div>
  );
}
