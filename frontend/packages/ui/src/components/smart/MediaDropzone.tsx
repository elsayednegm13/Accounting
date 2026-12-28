import * as React from 'react';
import { AlertCircle, Image as ImageIcon, Loader2, RotateCcw, UploadCloud } from 'lucide-react';
import { cn } from '../../lib/cn';
import { Button } from '../primitives/Button';
import { Badge } from '../primitives/Badge';

export interface MediaDropzoneProps {
  label: string;
  description?: string;
  hint?: string;
  accept?: string;
  maxSizeMb?: number;
  valueUrl?: string | null;
  fallbackPreviewUrl?: string | null;
  uploading?: boolean;
  disabled?: boolean;
  error?: string | null;
  locale?: 'ar' | 'en';
  previewAspect?: 'square' | 'wide' | 'logo' | 'icon';
  darkPreviewBg?: boolean;
  onSelectFile: (file: File) => void | Promise<void>;
  onRestoreDefault?: () => void | Promise<void>;
  testId?: string;
  className?: string;
}

const ASPECT_CLASSES: Record<NonNullable<MediaDropzoneProps['previewAspect']>, string> = {
  wide: 'aspect-[16/9] w-full',
  square: 'h-28 w-28',
  logo: 'h-20 w-full',
  icon: 'h-16 w-16',
};

function isAllowedByAccept(file: File, accept: string): boolean {
  const tokens = accept
    .split(',')
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean);

  if (tokens.length === 0) {
    return true;
  }

  const mime = (file.type || '').toLowerCase();
  const name = (file.name || '').toLowerCase();

  return tokens.some((token) => {
    if (token.startsWith('.')) {
      return name.endsWith(token);
    }
    if (token.endsWith('/*')) {
      return mime.startsWith(token.slice(0, -1));
    }
    return mime === token;
  });
}

export function MediaDropzone({
  label,
  description,
  hint,
  accept = 'image/png,image/jpeg,image/webp',
  maxSizeMb = 5,
  valueUrl,
  fallbackPreviewUrl,
  uploading = false,
  disabled = false,
  error = null,
  locale = 'ar',
  previewAspect = 'wide',
  darkPreviewBg = false,
  onSelectFile,
  onRestoreDefault,
  testId,
  className,
}: MediaDropzoneProps): React.JSX.Element {
  const isAr = locale === 'ar';
  const inputRef = React.useRef<HTMLInputElement | null>(null);
  const inputId = React.useId();
  const [dragging, setDragging] = React.useState(false);
  const [localError, setLocalError] = React.useState<string | null>(null);
  const [imgBroken, setImgBroken] = React.useState(false);

  const activePreviewUrl = valueUrl || fallbackPreviewUrl || null;
  const isCustom = Boolean(valueUrl);
  const displayError = error || localError;

  React.useEffect(() => {
    setImgBroken(false);
  }, [activePreviewUrl]);

  const validateAndEmit = (file: File | null | undefined): void => {
    if (!file || disabled || uploading) {
      return;
    }

    const lowerName = file.name.toLowerCase();
    const lowerMime = (file.type || '').toLowerCase();

    if (lowerMime.includes('svg') || lowerName.endsWith('.svg') || lowerName.endsWith('.svgz')) {
      setLocalError(
        isAr
          ? 'صيغة الرسوم المتجهة غير مسموح بها لدواعي الأمان؛ يُرجى رفع صورة بصيغة PNG أو JPG أو WebP.'
          : 'SVG files are not allowed for security reasons; please upload PNG, JPG, or WebP.'
      );
      return;
    }

    if (accept && !isAllowedByAccept(file, accept)) {
      setLocalError(
        isAr
          ? 'صيغة الملف غير مدعومة لهذا الموضع. يُرجى اختيار صيغة صالحة.'
          : 'Unsupported file format for this slot. Please select a valid image.'
      );
      return;
    }

    const maxBytes = maxSizeMb * 1024 * 1024;
    if (file.size > maxBytes) {
      setLocalError(
        isAr
          ? `يتجاوز حجم الملف الحد الأقصى المسموح به (${maxSizeMb} ميجابايت).`
          : `File exceeds the maximum allowed size of ${maxSizeMb} MB.`
      );
      return;
    }

    setLocalError(null);
    void onSelectFile(file);
  };

  const handleDragOver = (event: React.DragEvent<HTMLDivElement>): void => {
    event.preventDefault();
    event.stopPropagation();
    if (!disabled && !uploading) {
      setDragging(true);
    }
  };

  const handleDragLeave = (event: React.DragEvent<HTMLDivElement>): void => {
    event.preventDefault();
    event.stopPropagation();
    setDragging(false);
  };

  const handleDrop = (event: React.DragEvent<HTMLDivElement>): void => {
    event.preventDefault();
    event.stopPropagation();
    setDragging(false);
    const file = event.dataTransfer?.files?.[0];
    validateAndEmit(file);
  };

  const handleInputChange = (event: React.ChangeEvent<HTMLInputElement>): void => {
    const file = event.target.files?.[0];
    validateAndEmit(file);
    event.target.value = '';
  };

  return (
    <div
      data-testid={testId}
      className={cn(
        'flex flex-col gap-3 rounded-2xl border border-edge-subtle bg-surface-card p-4 text-start transition-colors',
        className
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor={inputId} className="text-sm font-bold text-ink-primary">
              {label}
            </label>
            <Badge variant={isCustom ? 'success' : 'default'}>
              {isCustom ? (isAr ? 'مخصّص' : 'Custom') : isAr ? 'افتراضي' : 'Default'}
            </Badge>
          </div>
          {description && (
            <p className="mt-0.5 text-xs text-ink-secondary">{description}</p>
          )}
        </div>

        {isCustom && onRestoreDefault && (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={disabled || uploading}
            onClick={() => void onRestoreDefault()}
            data-testid={testId ? `${testId}-restore` : undefined}
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>{isAr ? 'استعادة الافتراضي' : 'Restore Default'}</span>
          </Button>
        )}
      </div>

      {/* Dropzone interactive surface */}
      <div
        role="button"
        tabIndex={disabled || uploading ? -1 : 0}
        aria-label={label}
        aria-disabled={disabled || uploading}
        data-testid={testId ? `${testId}-dropzone` : undefined}
        onClick={() => {
          if (!disabled && !uploading) {
            inputRef.current?.click();
          }
        }}
        onKeyDown={(e) => {
          if ((e.key === 'Enter' || e.key === ' ') && !disabled && !uploading) {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        onDragOver={handleDragOver}
        onDragEnter={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={cn(
          'relative flex flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed p-3 transition-all outline-none focus-visible:ring-2 focus-visible:ring-brand-primary',
          dragging
            ? 'border-brand-primary bg-brand-primary-soft/50'
            : 'border-edge-strong bg-surface-canvas/70 hover:border-brand-primary/60',
          (disabled || uploading) && 'cursor-not-allowed opacity-70',
          !disabled && !uploading && 'cursor-pointer'
        )}
      >
        <input
          ref={inputRef}
          id={inputId}
          type="file"
          accept={accept}
          disabled={disabled || uploading}
          onChange={handleInputChange}
          data-testid={testId ? `${testId}-input` : undefined}
          className="sr-only"
        />

        {/* Preview container */}
        <div
          className={cn(
            'relative flex items-center justify-center overflow-hidden rounded-xl border border-edge-subtle',
            ASPECT_CLASSES[previewAspect],
            darkPreviewBg ? 'bg-slate-900 text-slate-200' : 'bg-surface-muted/80 text-ink-muted'
          )}
        >
          {activePreviewUrl && !imgBroken ? (
            <img
              src={activePreviewUrl}
              alt={label}
              onError={() => setImgBroken(true)}
              className={cn(
                'h-full w-full',
                previewAspect === 'logo' || previewAspect === 'icon'
                  ? 'object-contain p-2'
                  : 'object-cover'
              )}
            />
          ) : (
            <div className="flex flex-col items-center justify-center gap-1.5 p-3 text-center">
              <ImageIcon className="h-6 w-6 opacity-60" />
              <span className="text-[11px] font-medium opacity-80">
                {isAr ? 'لا توجد صورة مرفوعة' : 'No custom image'}
              </span>
            </div>
          )}

          {uploading && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 bg-slate-950/60 text-white backdrop-blur-[1px]">
              <Loader2 className="h-5 w-5 animate-spin" />
              <span className="text-xs font-semibold">
                {isAr ? 'جارٍ الرفع...' : 'Uploading...'}
              </span>
            </div>
          )}
        </div>

        {/* Upload call-to-action & constraints */}
        <div className="flex flex-col items-center gap-1 text-center">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-primary">
            <UploadCloud className="h-4 w-4 shrink-0" />
            <span>
              {isAr ? 'اسحب الصورة وأفلتها هنا أو انقر للاختيار' : 'Drag & drop image here or click to browse'}
            </span>
          </div>
          <p className="text-[11px] text-ink-muted">
            {hint ||
              (isAr
                ? `الصيغ المدعومة: PNG، JPG، WebP · الحد الأقصى ${maxSizeMb} ميجابايت`
                : `Supported: PNG, JPG, WebP · Max ${maxSizeMb} MB`)}
          </p>
        </div>
      </div>

      {displayError && (
        <div
          role="alert"
          data-testid={testId ? `${testId}-error` : undefined}
          className="flex items-start gap-2 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs font-medium text-red-700 dark:text-red-300"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{displayError}</span>
        </div>
      )}
    </div>
  );
}
