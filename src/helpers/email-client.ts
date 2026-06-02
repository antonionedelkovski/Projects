/**
 * MailHog REST API client for E2E email delivery verification.
 *
 * Activated by setting MAILHOG_API_URL to the MailHog web UI base URL
 * (e.g. http://localhost:8025 or https://mailhog.qa-auto.intellaquest.com).
 *
 * When the env var is absent, `EmailClient.fromEnv()` returns null — callers
 * should `test.skip(!client, 'MAILHOG_API_URL not configured')`.
 *
 * Setup for qa-auto: point the portal's SMTP relay at a MailHog instance and
 * export the API URL above. Once the first real workflow email arrives, add
 * assertions against the observed subject/body.
 *
 * MailHog API: https://github.com/mailhog/MailHog/blob/master/docs/APIv2.md
 */

export interface EmailMessage {
  id: string;
  from: string;
  to: string[];
  subject: string;
  textBody: string;
  htmlBody: string;
  receivedAt: Date;
}

interface MhAddr {
  Mailbox: string;
  Domain: string;
}

interface MhMessage {
  ID: string;
  From: MhAddr;
  To: MhAddr[];
  Content: {
    Headers: Record<string, string[]>;
    Body: string;
  };
  MIME: { Parts?: Array<{ Headers: Record<string, string[]>; Body: string }> } | null;
  Created: string;
}

interface MhListResponse {
  total: number;
  count: number;
  start: number;
  items: MhMessage[];
}

function mhAddr(a: MhAddr): string {
  return `${a.Mailbox}@${a.Domain}`;
}

export class EmailClient {
  constructor(private readonly apiUrl: string) {}

  /** Returns a configured client when MAILHOG_API_URL is set, otherwise null. */
  static fromEnv(): EmailClient | null {
    const url = process.env['MAILHOG_API_URL'];
    return url ? new EmailClient(url.replace(/\/$/, '')) : null;
  }

  /** Delete all messages currently in the MailHog inbox. */
  async clearInbox(): Promise<void> {
    const res = await fetch(`${this.apiUrl}/api/v1/messages`, { method: 'DELETE' });
    if (!res.ok) throw new Error(`MailHog DELETE /api/v1/messages → ${res.status}`);
  }

  /** Fetch all messages currently in the inbox. */
  async getMessages(): Promise<EmailMessage[]> {
    const res = await fetch(`${this.apiUrl}/api/v2/messages`);
    if (!res.ok) throw new Error(`MailHog GET /api/v2/messages → ${res.status}`);
    const data = (await res.json()) as MhListResponse;
    return (data.items ?? []).map((m) => this.mapMessage(m));
  }

  /**
   * Poll until an email matching `to` + `subject` appears, or throw.
   * `to` is matched as a case-insensitive substring of each recipient address.
   */
  async waitForEmail(opts: {
    to: string;
    subject: RegExp | string;
    timeoutMs?: number;
    intervalMs?: number;
  }): Promise<EmailMessage> {
    const { to, subject, timeoutMs = 30_000, intervalMs = 3_000 } = opts;
    const deadline = Date.now() + timeoutMs;

    while (Date.now() < deadline) {
      const messages = await this.getMessages();
      const match = messages.find(
        (m) =>
          m.to.some((addr) => addr.toLowerCase().includes(to.toLowerCase())) &&
          (subject instanceof RegExp ? subject.test(m.subject) : m.subject.includes(subject)),
      );
      if (match) return match;
      const remaining = deadline - Date.now();
      if (remaining > 0) {
        await new Promise<void>((r) => setTimeout(r, Math.min(intervalMs, remaining)));
      }
    }

    const subjectDesc = subject instanceof RegExp ? subject.toString() : `"${subject}"`;
    throw new Error(
      `No email found: to="${to}", subject=${subjectDesc} within ${timeoutMs}ms`,
    );
  }

  private mapMessage(msg: MhMessage): EmailMessage {
    const textBody = this.extractMimePart(msg, 'text/plain') ?? msg.Content.Body;
    const htmlBody = this.extractMimePart(msg, 'text/html') ?? '';
    return {
      id: msg.ID,
      from: mhAddr(msg.From),
      to: msg.To.map(mhAddr),
      subject: msg.Content.Headers['Subject']?.[0] ?? '',
      textBody,
      htmlBody,
      receivedAt: new Date(msg.Created),
    };
  }

  private extractMimePart(msg: MhMessage, contentType: string): string | null {
    for (const part of msg.MIME?.Parts ?? []) {
      if ((part.Headers['Content-Type']?.[0] ?? '').startsWith(contentType)) {
        return part.Body;
      }
    }
    return null;
  }
}
