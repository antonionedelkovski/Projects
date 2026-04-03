import { type APIRequestContext, type APIResponse } from '@playwright/test';

/** Typed error marker returned by API methods when a request fails. */
export interface ApiError {
  _status: number;
  _ok: false;
}

/**
 * Lightweight API client for test teardown / cleanup.
 *
 * NOTE: The backend is .NET RPC — most speculative REST endpoints return 404.
 * Only `deleteDocument` and `listDocuments` are confirmed working. Do NOT add
 * workflow methods (submit, approve, issue, etc.) without verifying the endpoint.
 */
export class ApiClient {
  constructor(
    private readonly request: APIRequestContext,
    private readonly baseUrl: string,
  ) {}

  /** Throw with useful context if response is not 2xx. */
  private async assertOk(response: APIResponse, context: string): Promise<APIResponse> {
    if (!response.ok()) {
      const body = await response.text().catch(() => '<no body>');
      throw new Error(`${context} failed (${response.status()}): ${body.substring(0, 500)}`);
    }
    return response;
  }

  /** Delete a document by ID (cleanup). */
  async deleteDocument(documentId: string): Promise<APIResponse> {
    return this.request.delete(`${this.baseUrl}/api/documents/${documentId}`);
  }

  /** Fetch current user profile. Useful to verify auth state. */
  async getCurrentUser(): Promise<Record<string, unknown> | ApiError> {
    const response = await this.request.get(`${this.baseUrl}/api/users/me`);
    if (!response.ok()) return { _status: response.status(), _ok: false } satisfies ApiError;
    return response.json().catch((): ApiError => ({ _status: response.status(), _ok: false }));
  }

  /** Fetch site-scoped documents list. */
  async listDocuments(sitePath: string, params?: Record<string, string>): Promise<Record<string, unknown> | Record<string, unknown>[] | ApiError> {
    const query = new URLSearchParams(params).toString();
    const url = `${this.baseUrl}/api${sitePath}/documents${query ? `?${query}` : ''}`;
    const response = await this.request.get(url);
    if (!response.ok()) return { _status: response.status(), _ok: false } satisfies ApiError;
    return response.json().catch((): ApiError => ({ _status: response.status(), _ok: false }));
  }
}
