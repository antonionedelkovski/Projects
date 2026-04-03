import { request } from '@playwright/test';

export async function createApiContext(storageState: string) {
  return request.newContext({
    baseURL: process.env.BASE_URL,
    storageState,
  });
}