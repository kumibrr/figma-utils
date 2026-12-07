import { afterEach, expect, it, vi } from 'vitest';

import type { MethodName, Methods, RpcPublishProgress, RpcRequest, RpcResponse } from '../src/shared/messages';

const settings = { repository: 'acme/ui', base: 'main', folder: 'tokens' };

async function openPlugin() {
  vi.resetModules();
  const data = new Map<string, unknown>([
    ['github-token', 'previous-test-token'],
    ['github-settings', settings],
    ['destination', 'github'],
  ]);
  const repos = [{ name: 'ui', full_name: 'acme/ui', owner: { login: 'acme' }, default_branch: 'main', permissions: { push: true } }];
  const fetch = vi.fn(async (_url: string, options: { method: string; headers: Record<string, string> }) =>
    options.headers.Authorization === 'Bearer rejected-test-token'
      ? new Response('{}', { status: 401 })
      : Response.json(repos)
  );
  const replies: (RpcResponse | RpcPublishProgress)[] = [];
  const ui = {
    postMessage: (reply: RpcResponse | RpcPublishProgress) => { replies.push(reply); },
    onmessage: async (_message: RpcRequest) => {},
  };
  vi.stubGlobal('fetch', fetch);
  vi.stubGlobal('__html__', '');
  vi.stubGlobal('figma', {
    ui,
    showUI() {},
    editorType: 'figma',
    root: { getSharedPluginData: () => '' },
    clientStorage: {
      getAsync: async (key: string) => data.get(key),
      setAsync: async (key: string, value: unknown) => { data.set(key, value); },
      deleteAsync: async (key: string) => { data.delete(key); },
    },
  });
  await import('../src/plugin/main');
  return {
    data,
    fetch,
    replies,
    async call<K extends MethodName>(method: K, ...params: Parameters<Methods[K]>) {
      await ui.onmessage({ rpc: 'request', id: 1, method, params } as RpcRequest);
      const reply = replies.at(-1);
      if (reply?.rpc !== 'response') throw new Error('Expected an RPC response.');
      return reply;
    },
  };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

it('uses a saved token for GitHub on demand without sending it to the UI', async () => {
  const { call, fetch } = await openPlugin();
  const prefs = await call('getPrefs');
  expect(prefs.result).toMatchObject({ hasToken: true, settings, destination: 'github' });
  expect(JSON.stringify(prefs)).not.toContain('previous-test-token');
  expect(fetch).not.toHaveBeenCalled();

  const repos = await call('listGitHubRepos');
  expect(repos.result).toMatchObject([{ fullName: 'acme/ui' }]);
  expect(fetch).toHaveBeenCalledWith('https://api.github.com/user/repos?per_page=100&sort=full_name&page=1', expect.objectContaining({
    headers: expect.objectContaining({ Authorization: 'Bearer previous-test-token' }),
  }));
  expect(JSON.stringify(repos)).not.toContain('previous-test-token');
});

it('keeps the previous token if replacement fails and forgets a saved token on request', async () => {
  const { call, data } = await openPlugin();
  const rejected = await call('connectGitHub', 'rejected-test-token');
  expect(rejected.error).toBe('GitHub rejected the token.');
  expect(data.get('github-token')).toBe('previous-test-token');

  const connected = await call('connectGitHub', 'accepted-test-token');
  expect(connected.result).toMatchObject([{ fullName: 'acme/ui' }]);
  expect(data.get('github-token')).toBe('accepted-test-token');
  expect(JSON.stringify(connected)).not.toContain('accepted-test-token');

  await call('forgetGitHubToken');
  expect(data.has('github-token')).toBe(false);
  const prefs = await call('getPrefs');
  expect(prefs.result).toMatchObject({ hasToken: false, settings, destination: 'github' });
});

it('publishes from the sandbox with the saved token and reports progress to the UI', async () => {
  const { call, fetch, replies } = await openPlugin();
  const url = 'https://api.github.com/repos/acme/ui';
  const routes = new Map([
    [`GET ${url}/git/ref/heads/main`, { object: { sha: 'base-commit' } }],
    [`GET ${url}/git/commits/base-commit`, { tree: { sha: 'base-tree' } }],
    [`GET ${url}/git/trees/base-tree`, { tree: [] }],
    [`POST ${url}/git/trees`, { sha: 'new-tree' }],
    [`POST ${url}/git/commits`, { sha: 'new-commit' }],
    [`POST ${url}/git/refs`, {}],
    [`GET ${url}/compare/main...new-commit`, { files: [] }],
    [`POST ${url}/pulls`, { number: 42, html_url: 'https://github.com/acme/ui/pull/42' }],
  ]);
  fetch.mockImplementation(async (path, options) => {
    const json = routes.get(`${options.method} ${path}`);
    return options.headers.Authorization === 'Bearer previous-test-token' && json
      ? Response.json(json)
      : new Response('{}', { status: 401 });
  });

  const reply = await call('publishToGitHub', settings, [{ path: 'example.json', json: '{}\n' }]);
  expect(reply.result).toMatchObject({ kind: 'opened', number: 42 });
  expect(replies.filter((item) => item.rpc === 'publish-progress').map((item) => item.step))
    .toEqual(['reading', 'committing', 'branching', 'opening']);
  expect(JSON.stringify(replies)).not.toContain('previous-test-token');
});
