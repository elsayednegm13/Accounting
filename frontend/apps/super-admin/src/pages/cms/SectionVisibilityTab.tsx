import * as React from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { Badge, Button, Grid, GridItem, SectionCard, SwitchCard } from '@accounting/ui';
import {
  CMS_SECTION_DEFINITIONS,
  DEFAULT_CMS_VISIBILITY,
  type CmsVisibilityKey,
  type CmsVisibilityMap,
} from './types';

export interface SectionVisibilityTabProps {
  isAr: boolean;
  visibility: CmsVisibilityMap;
  onChangeVisibility: React.Dispatch<React.SetStateAction<CmsVisibilityMap>>;
}

export function SectionVisibilityTab({
  isAr,
  visibility,
  onChangeVisibility,
}: SectionVisibilityTabProps): React.JSX.Element {
  const visibleCount = Object.values(visibility).filter(Boolean).length;
  const totalCount = CMS_SECTION_DEFINITIONS.length;

  const toggleSection = (key: CmsVisibilityKey, checked: boolean): void => {
    onChangeVisibility((prev) => ({ ...prev, [key]: checked }));
  };

  return (
    <SectionCard
      title={isAr ? 'التحكم بإظهار وإخفاء أقسام الصفحة الرئيسية' : 'Landing Page Section Visibility'}
      description={
        isAr
          ? 'عند إخفاء أي قسم يختفي تلقائياً من الصفحة الرئيسية ومن شريط التنقل العلوي لتفادي أي روابط غير فعّالة.'
          : 'Hidden sections are removed automatically from both the landing page and the top navigation bar.'
      }
      headerAction={
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant={visibleCount === totalCount ? 'success' : 'info'}>
            {isAr
              ? `${visibleCount} من ${totalCount} أقسام مفعّلة`
              : `${visibleCount} of ${totalCount} sections visible`}
          </Badge>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => onChangeVisibility({ ...DEFAULT_CMS_VISIBILITY })}
          >
            <Eye className="h-3.5 w-3.5" />
            <span>{isAr ? 'إظهار الكل' : 'Show All'}</span>
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() =>
              onChangeVisibility({
                hero: true,
                trust_bar: false,
                sectors: false,
                features: true,
                modules: false,
                pricing: true,
                how_it_works: false,
                contact: true,
                faq: false,
                final_cta: false,
              })
            }
          >
            <EyeOff className="h-3.5 w-3.5" />
            <span>{isAr ? 'الأساسية فقط' : 'Essential Only'}</span>
          </Button>
        </div>
      }
    >
      <Grid cols={12} gap="md">
        {CMS_SECTION_DEFINITIONS.map((section) => (
          <GridItem key={section.key} colSpan={12} mdColSpan={6}>
            <SwitchCard
              data-testid={`visibility-switch-${section.key}`}
              title={isAr ? section.titleAr : section.titleEn}
              description={isAr ? section.descriptionAr : section.descriptionEn}
              checked={Boolean(visibility[section.key])}
              onCheckedChange={(checked) => toggleSection(section.key, checked)}
            />
          </GridItem>
        ))}
      </Grid>
    </SectionCard>
  );
}
