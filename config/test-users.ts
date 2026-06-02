/**
 * Single source of truth for which env vars belong to which role.
 *
 * Imported by:
 *   - src/fixtures/index.ts (browser-context fixtures, ApiClient fixtures)
 *   - src/helpers/session-guard.ts (mid-test re-authentication)
 *   - tests/setup/auth.setup.ts (initial OIDC login per role)
 *
 * Add a new role here, and every consumer picks it up automatically.
 */
export type UserRole =
  | 'standard'
  | 'admin'
  | 'reader'
  | 'contributor'
  | 'externalApprover'
  | 'pqStandard'
  | 'pqAdmin'
  | 'ssAdmin';

/** [usernameEnvVar, passwordEnvVar] for each role. */
const ROLE_ENV_VARS: Record<UserRole, readonly [string, string]> = {
  standard: ['DQ_USERNAME', 'DQ_PASSWORD'],
  admin: ['DQ_ADMIN_USERNAME', 'DQ_ADMIN_PASSWORD'],
  reader: ['DQ_READER_USERNAME', 'DQ_READER_PASSWORD'],
  contributor: ['DQ_CONTRIBUTOR_USERNAME', 'DQ_CONTRIBUTOR_PASSWORD'],
  externalApprover: ['DQ_EXTERNAL_USERNAME', 'DQ_EXTERNAL_PASSWORD'],
  pqStandard: ['PQ_USERNAME', 'PQ_PASSWORD'],
  pqAdmin: ['PQ_ADMIN_USERNAME', 'PQ_ADMIN_PASSWORD'],
  ssAdmin: ['SS_ADMIN_USERNAME', 'SS_ADMIN_PASSWORD'],
};

/**
 * Reads role-specific credentials from the environment.
 *
 * Returns `undefined` for missing values — callers decide whether to fall back
 * to the standard user (silent — for fixtures whose tests don't care about role
 * isolation) or fail loudly (for permission tests).
 */
export function getRoleCredentials(role: UserRole): { username?: string; password?: string } {
  const [userVar, pwdVar] = ROLE_ENV_VARS[role];
  return {
    username: process.env[userVar],
    password: process.env[pwdVar],
  };
}

/**
 * Like `getRoleCredentials`, but falls back to standard-user credentials when
 * the role-specific ones are missing. Useful for setup steps that just need
 * *some* authenticated session — not for permission tests.
 */
export function getRoleCredentialsWithFallback(role: UserRole): { username: string; password: string } {
  const direct = getRoleCredentials(role);
  if (direct.username && direct.password) {
    return { username: direct.username, password: direct.password };
  }
  const std = getRoleCredentials('standard');
  if (!std.username || !std.password) {
    throw new Error(
      `[test-users] Cannot resolve credentials for role "${role}": role-specific env vars not set ` +
        `and DQ_USERNAME / DQ_PASSWORD also missing.`,
    );
  }
  return { username: std.username, password: std.password };
}
