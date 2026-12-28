import { apiRequest, downloadAuthenticatedBinary } from './client';
import type {
  PrintDocumentType,
  PrintTemplateSchemaDto,
  PrintTemplateDto,
  ExcelImportDataset,
  ExcelExportDataset,
  ExcelImportJobDto,
} from './types';

export const tenantPrintExcelApi = {
  // Phase 8 — Print Templates Studio & Gotenberg PDF Downloads
  listPrintTemplates: (documentType?: PrintDocumentType) => {
    const qs = documentType ? `?document_type=${encodeURIComponent(documentType)}` : '';
    return apiRequest<{
      templates: PrintTemplateDto[];
      presets: Array<Omit<PrintTemplateDto, 'id' | 'is_default' | 'is_system'>>;
    }>(`/api/v1/tenant/print-templates${qs}`);
  },
  createPrintTemplate: (payload: {
    document_type: PrintDocumentType;
    name_ar: string;
    name_en: string;
    preset_key?: PrintTemplateDto['preset_key'];
    paper_size?: PrintTemplateDto['paper_size'];
    orientation?: PrintTemplateDto['orientation'];
    language_mode?: PrintTemplateDto['language_mode'];
    is_default?: boolean;
    schema_json: PrintTemplateSchemaDto;
    stamp_file_id?: string | null;
    signature_file_id?: string | null;
  }) =>
    apiRequest<PrintTemplateDto>('/api/v1/tenant/print-templates', {
      method: 'POST',
      body: payload,
    }),
  updatePrintTemplate: (
    id: string,
    payload: Partial<{
      name_ar: string;
      name_en: string;
      preset_key: PrintTemplateDto['preset_key'];
      paper_size: PrintTemplateDto['paper_size'];
      orientation: PrintTemplateDto['orientation'];
      language_mode: PrintTemplateDto['language_mode'];
      is_default: boolean;
      schema_json: PrintTemplateSchemaDto;
      stamp_file_id: string | null;
      signature_file_id: string | null;
    }>
  ) =>
    apiRequest<PrintTemplateDto>(`/api/v1/tenant/print-templates/${id}`, {
      method: 'PUT',
      body: payload,
    }),
  deletePrintTemplate: (id: string) =>
    apiRequest<null>(`/api/v1/tenant/print-templates/${id}`, { method: 'DELETE' }),
  setDefaultPrintTemplate: (id: string) =>
    apiRequest<PrintTemplateDto>(`/api/v1/tenant/print-templates/${id}/set-default`, { method: 'POST' }),
  duplicatePrintTemplate: (id: string) =>
    apiRequest<PrintTemplateDto>(`/api/v1/tenant/print-templates/${id}/duplicate`, { method: 'POST' }),

  downloadInvoicePdf: (invoiceId: string, invoiceNumber: string, templateId?: string) => {
    const qs = templateId ? `?template_id=${encodeURIComponent(templateId)}` : '';
    return downloadAuthenticatedBinary(
      `/api/v1/tenant/print/invoices/${invoiceId}/pdf${qs}`,
      `${invoiceNumber}.pdf`
    );
  },
  downloadQuotePdf: (quoteId: string, quoteNumber: string, templateId?: string) => {
    const qs = templateId ? `?template_id=${encodeURIComponent(templateId)}` : '';
    return downloadAuthenticatedBinary(
      `/api/v1/tenant/print/quotes/${quoteId}/pdf${qs}`,
      `${quoteNumber}.pdf`
    );
  },
  downloadReportPdf: (
    reportType: 'income_statement' | 'balance_sheet' | 'cash_flow' | 'vat_return' | 'branches_pos',
    params: { from_date?: string; to_date?: string; as_of_date?: string; branch_id?: string; template_id?: string }
  ) => {
    const qs = new URLSearchParams();
    if (params.from_date) qs.set('from_date', params.from_date);
    if (params.to_date) qs.set('to_date', params.to_date);
    if (params.as_of_date) qs.set('as_of_date', params.as_of_date);
    if (params.branch_id) qs.set('branch_id', params.branch_id);
    if (params.template_id) qs.set('template_id', params.template_id);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return downloadAuthenticatedBinary(
      `/api/v1/tenant/print/reports/${reportType}/pdf${suffix}`,
      `${reportType}.pdf`
    );
  },

  // Phase 8 — Smart Excel Import / Export
  downloadExcelTemplate: (dataset: ExcelImportDataset, locale: 'ar' | 'en' = 'ar') =>
    downloadAuthenticatedBinary(
      `/api/v1/tenant/excel/templates/${dataset}?locale=${locale}`,
      `template_${dataset}.xlsx`
    ),
  previewExcelImport: (dataset: ExcelImportDataset, file: File) => {
    const form = new FormData();
    form.append('dataset', dataset);
    form.append('file', file);
    return apiRequest<ExcelImportJobDto>('/api/v1/tenant/excel/import/preview', {
      method: 'POST',
      body: form,
    });
  },
  listExcelImportJobs: () => apiRequest<ExcelImportJobDto[]>('/api/v1/tenant/excel/import/jobs'),
  commitExcelImport: (jobId: string, payload: { skip_errors: boolean; async?: boolean }) =>
    apiRequest<{ job: ExcelImportJobDto; queued: boolean }>(
      `/api/v1/tenant/excel/import/jobs/${jobId}/commit`,
      { method: 'POST', body: payload }
    ),
  exportExcelDataset: (
    dataset: ExcelExportDataset,
    params: { from_date?: string; to_date?: string; as_of_date?: string; branch_id?: string; locale?: 'ar' | 'en' }
  ) => {
    const qs = new URLSearchParams();
    if (params.from_date) qs.set('from_date', params.from_date);
    if (params.to_date) qs.set('to_date', params.to_date);
    if (params.as_of_date) qs.set('as_of_date', params.as_of_date);
    if (params.branch_id) qs.set('branch_id', params.branch_id);
    if (params.locale) qs.set('locale', params.locale);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return downloadAuthenticatedBinary(
      `/api/v1/tenant/excel/export/${dataset}${suffix}`,
      `${dataset}_export.xlsx`
    );
  },

};
