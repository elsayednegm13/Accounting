export * from './client';
export * from './types';
import { tenantAuthApi } from './auth';
import { tenantHubApi } from './hub';
import { tenantAccountingApi } from './accounting';
import { tenantOperationsApi } from './operations';
import { tenantPosApi } from './pos';
import { tenantReportsApi } from './reports';
import { tenantPrintExcelApi } from './print-excel';
import { tenantInventoryApi } from './inventory';
import { tenantPurchasingApi } from './purchasing';
import { tenantBillingApi } from './billing';

export const tenantApi = {
  ...tenantAuthApi,
  ...tenantHubApi,
  ...tenantAccountingApi,
  ...tenantOperationsApi,
  ...tenantPosApi,
  ...tenantReportsApi,
  ...tenantPrintExcelApi,
  ...tenantInventoryApi,
  ...tenantPurchasingApi,
  ...tenantBillingApi,
};
