import { afterEach, describe, expect, it, vi } from 'vitest';

import { loadPrefs } from '../src/plugin/storage';

function stubStorage(stored: Record<string, unknown> = {}) {
  const data = new Map(Object.entries(stored));
  vi.stubGlobal('figma', {
    clientStorage: {
      getAsync: async (key: string) => data.get(key),
    },
  });
  return data;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('loadPrefs', () => {
  it('recognizes a previously saved credential without exposing it in preferences', async () => {
    const settings = { repository: 'acme/ui', base: 'main', folder: 'tokens' };
    const data = stubStorage({
      'github-token': 'legacy-test-token',
      'github-settings': settings,
      destination: 'github',
    });

    expect(await loadPrefs()).toEqual({ settings, destination: 'github', hasToken: true });
    expect(data.get('github-token')).toBe('legacy-test-token');
  });

  it('defaults to a local download when no destination has been chosen', async () => {
    stubStorage();

    expect(await loadPrefs()).toEqual({ settings: null, destination: 'computer', hasToken: false });
  });
});
