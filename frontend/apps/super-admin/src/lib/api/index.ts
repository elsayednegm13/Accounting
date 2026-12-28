export * from './client';
export * from './types';
import { superAdminPlatformApi } from './platform';
import { superAdminCommerceApi } from './commerce';
import { superAdminCommsApi } from './comms';
import { superAdminProfileApi } from './profile';

export const superAdminApi = {
  ...superAdminPlatformApi,
  ...superAdminCommerceApi,
  ...superAdminCommsApi,
  ...superAdminProfileApi,
};
