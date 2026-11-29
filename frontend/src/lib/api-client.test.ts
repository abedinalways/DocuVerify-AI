import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  ApiError,
  buildQueryString,
  extractErrorMessage,
  requestJson,
} from './api-client';

describe('api-client', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('builds query strings skipping empty or undefined values', () => {
    expect(
      buildQueryString({
        q: 'invoice',
        status: undefined,
        supplier: '',
        page: 2,
      }),
    ).toBe('?q=invoice&page=2');

    expect(buildQueryString({ empty: undefined })).toBe('');
  });

  it('extracts readable error messages from ApiError and Error', () => {
    expect(extractErrorMessage(new ApiError('Not found', 404))).toBe('Not found');
    expect(extractErrorMessage(new Error('Network down'))).toBe('Network down');
    expect(extractErrorMessage('unknown', 'Fallback')).toBe('Fallback');
  });

  it('throws ApiError with normalized backend message on HTTP errors', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: false,
      status: 400,
      headers: new Headers({ 'content-type': 'application/json' }),
      json: async () => ({ message: ['total must be a number'] }),
    } as Response);

    await expect(requestJson('/documents/123')).rejects.toMatchObject({
      name: 'ApiError',
      statusCode: 400,
      message: 'total must be a number',
    });
  });
});
