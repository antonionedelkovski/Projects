/**
 * Test user credential references.
 * Actual values come from environment variables — never hardcode secrets.
 */
export const TEST_USERS = {
  standard: {
    username: process.env.DQ_USERNAME!,
    password: process.env.DQ_PASSWORD!,
    role: 'standard-user',
  },
  admin: {
    username: process.env.DQ_ADMIN_USERNAME || process.env.DQ_USERNAME!,
    password: process.env.DQ_ADMIN_PASSWORD || process.env.DQ_PASSWORD!,
    role: 'admin',
  },
  readonly: {
    username: process.env.DQ_READONLY_USERNAME || '',
    password: process.env.DQ_READONLY_PASSWORD || '',
    role: 'readonly',
  },
  pqStandard: {
    username: process.env.PQ_USERNAME || process.env.DQ_USERNAME!,
    password: process.env.PQ_PASSWORD || process.env.DQ_PASSWORD!,
    role: 'pq-standard-user',
  },
  pqAdmin: {
    username: process.env.PQ_ADMIN_USERNAME || process.env.DQ_ADMIN_USERNAME || process.env.DQ_USERNAME!,
    password: process.env.PQ_ADMIN_PASSWORD || process.env.DQ_ADMIN_PASSWORD || process.env.DQ_PASSWORD!,
    role: 'pq-admin',
  },
  ssAdmin: {
    username: process.env.SS_ADMIN_USERNAME || process.env.DQ_ADMIN_USERNAME || process.env.DQ_USERNAME!,
    password: process.env.SS_ADMIN_PASSWORD || process.env.DQ_ADMIN_PASSWORD || process.env.DQ_PASSWORD!,
    role: 'ss-admin',
  },
} as const;

export type UserRole = keyof typeof TEST_USERS;
