import { describe, expect, it } from 'vitest';

import { healthHandler } from '@/routes/health';

describe('server bootstrap', () => {
  it('exposes required environment defaults', () => {
    expect(Number(process.env.RATE_LIMIT_MAX ?? 100)).toBeGreaterThan(0);
  });

  it('provides a reusable health handler', () => {
    expect(typeof healthHandler).toBe('function');
  });
});
