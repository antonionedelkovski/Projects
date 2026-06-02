import { test, expect } from '@fixtures/index';
import { EmailClient } from '@helpers/email-client';

/**
 * Email delivery infrastructure smoke test.
 *
 * This spec only verifies that the MailHog API is reachable and returns a
 * valid response. Workflow-triggered email assertions (submit → approver
 * inbox, approve → submitter inbox) are intentionally absent: they depend on
 * qa-auto's SMTP relay pointing at a test inbox, which has not been
 * provisioned. Add those tests once:
 *
 *   1. qa-auto SMTP is routed to a MailHog or equivalent instance
 *   2. A real workflow email arrives and the subject/body pattern is known
 *   3. DQ_USER_EMAIL / DQ_ADMIN_EMAIL env vars are defined
 *
 * Prerequisites:
 *   MAILHOG_API_URL  — MailHog web UI base URL (e.g. http://localhost:8025)
 *                      Set in .env; all tests skip when absent.
 */

const emailClient = EmailClient.fromEnv();

test.describe('@regression Email delivery — MailHog connectivity', () => {
  test('[01] MailHog API responds and returns a message list', async () => {
    test.skip(!emailClient, 'MAILHOG_API_URL not configured — see .env.example');

    const messages = await emailClient!.getMessages();

    expect(Array.isArray(messages)).toBe(true);
    // Each message in the list (if any) must have the expected shape.
    for (const m of messages) {
      expect(typeof m.id).toBe('string');
      expect(typeof m.subject).toBe('string');
      expect(Array.isArray(m.to)).toBe(true);
    }
  });
});
