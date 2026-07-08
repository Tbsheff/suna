import { describe, expect, test } from 'bun:test';
import { parseOriginList, uniqueOriginList } from '../shared/cors-origins';

describe('cors origin helpers', () => {
  test('parses comma-separated origin env values', () => {
    expect(parseOriginList('https://app.example.com, http://localhost:3000,')).toEqual([
      'https://app.example.com',
      'http://localhost:3000',
    ]);
  });

  test('deduplicates Better Auth trusted origins with static CORS origins', () => {
    const corsOrigins = uniqueOriginList([
      'https://www.kortix.com',
      'http://localhost:3000',
      ...parseOriginList('https://self-host.example.com,http://localhost:3000'),
    ]);

    expect(corsOrigins).toContain('https://self-host.example.com');
    expect(corsOrigins.filter((origin) => origin === 'http://localhost:3000')).toHaveLength(1);
  });
});
