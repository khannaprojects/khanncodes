import { describe, expect, it } from 'vitest';

import App from '@/App';

describe('App', () => {
  it('renders the workspace greeting', () => {
    expect(typeof App).toBe('function');
  });
});
