import { describe, expect, test } from 'bun:test';
import {
  appendPreviewToken,
  buildPreviewAuthEndpoint,
  isSubdomainPreviewUrl,
} from './use-authenticated-preview-url';

describe('buildPreviewAuthEndpoint', () => {
  test('builds auth URLs from canonical preview paths', () => {
    expect(buildPreviewAuthEndpoint('http://localhost:8008/v1/p/kortix-sandbox/4502/index.html'))
      .toBe('http://localhost:8008/v1/p/auth');
  });

  test('derives the auth endpoint from a trusted server origin', () => {
    expect(buildPreviewAuthEndpoint(
      'http://localhost:8008/proxy/4502/v1/p/kortix-sandbox/4502/index.html',
      'http://localhost:8008/v1/p/kortix-sandbox/8000',
    )).toBe('http://localhost:8008/v1/p/auth');
  });

  test('rejects a proxied preview whose origin is not the trusted server', () => {
    expect(buildPreviewAuthEndpoint(
      'http://localhost:8000/proxy/4502/v1/p/kortix-sandbox/4502/index.html',
      'http://localhost:8008/v1/p/kortix-sandbox/8000',
    )).toBeNull();
  });

  test('never nests auth requests under a proxied app path', () => {
    expect(buildPreviewAuthEndpoint('http://localhost:8000/proxy/4502/v1/p/kortix-sandbox/4502/index.html'))
      .toBe('http://localhost:8000/v1/p/auth');
  });

  test('appends opaque preview credentials only for subdomain previews', () => {
    const subdomainUrl = 'http://p4502-kortix-sandbox.localhost:8008/index.html';
    const pathUrl = 'http://localhost:8008/v1/p/kortix-sandbox/4502/index.html';

    expect(isSubdomainPreviewUrl(subdomainUrl)).toBe(true);
    expect(appendPreviewToken(subdomainUrl, 'kortix_preview_token')).toBe(
      'http://p4502-kortix-sandbox.localhost:8008/index.html?token=kortix_preview_token',
    );
    expect(isSubdomainPreviewUrl(pathUrl)).toBe(false);
  });
});
