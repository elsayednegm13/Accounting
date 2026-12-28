import { apiRequest } from './client';
import type {
  IncomeStatementDto,
  BalanceSheetDto,
  CashFlowStatementDto,
  VatReturnReportDto,
  BranchesPosReportDto,
} from './types';

export const tenantReportsApi = {
  // Phase 8 — Financial & ZATCA VAT Reports
  getIncomeStatement: (params: { from_date: string; to_date: string; branch_id?: string; cost_center_id?: string }) => {
    const qs = new URLSearchParams({ from_date: params.from_date, to_date: params.to_date });
    if (params.branch_id) qs.set('branch_id', params.branch_id);
    if (params.cost_center_id) qs.set('cost_center_id', params.cost_center_id);
    return apiRequest<IncomeStatementDto>(`/api/v1/tenant/reports/income-statement?${qs.toString()}`);
  },
  getBalanceSheet: (params: { as_of_date: string; branch_id?: string }) => {
    const qs = new URLSearchParams({ as_of_date: params.as_of_date });
    if (params.branch_id) qs.set('branch_id', params.branch_id);
    return apiRequest<BalanceSheetDto>(`/api/v1/tenant/reports/balance-sheet?${qs.toString()}`);
  },
  getCashFlow: (params: { from_date: string; to_date: string; branch_id?: string }) => {
    const qs = new URLSearchParams({ from_date: params.from_date, to_date: params.to_date });
    if (params.branch_id) qs.set('branch_id', params.branch_id);
    return apiRequest<CashFlowStatementDto>(`/api/v1/tenant/reports/cash-flow?${qs.toString()}`);
  },
  getVatReturn: (params: { from_date: string; to_date: string; branch_id?: string }) => {
    const qs = new URLSearchParams({ from_date: params.from_date, to_date: params.to_date });
    if (params.branch_id) qs.set('branch_id', params.branch_id);
    return apiRequest<VatReturnReportDto>(`/api/v1/tenant/reports/vat-return?${qs.toString()}`);
  },
  getBranchesPosReport: (params: { from_date: string; to_date: string; branch_id?: string }) => {
    const qs = new URLSearchParams({ from_date: params.from_date, to_date: params.to_date });
    if (params.branch_id) qs.set('branch_id', params.branch_id);
    return apiRequest<BranchesPosReportDto>(`/api/v1/tenant/reports/branches-pos?${qs.toString()}`);
  },

};
