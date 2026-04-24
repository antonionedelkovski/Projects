import { QA_ENV } from './env.qa';
import { QA_AUTO_ENV } from './env.qa-auto';
import { STAGING_ENV } from './env.staging';

export type { EnvironmentConfig } from './env.types';

const ENVS = { qa: QA_ENV, 'qa-auto': QA_AUTO_ENV, staging: STAGING_ENV } as const;

export const ENV = ENVS[(process.env.TEST_ENV || 'qa-auto') as keyof typeof ENVS];
