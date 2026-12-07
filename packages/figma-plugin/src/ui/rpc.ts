import type { PublishStep } from '../github/publish';
import type { MethodName, Methods, RpcPublishProgress, RpcResponse } from '../shared/messages';

let nextId = 1;
const pending = new Map<number, {
  resolve: (value: unknown) => void;
  reject: (error: Error) => void;
  onStep?: (step: PublishStep) => void;
}>();

window.addEventListener('message', (event: MessageEvent) => {
  const message = event.data?.pluginMessage as RpcResponse | RpcPublishProgress | undefined;
  if (!message) {
    return;
  }
  const request = pending.get(message.id);
  if (!request) {
    return;
  }
  if (message.rpc === 'publish-progress') {
    request.onStep?.(message.step);
    return;
  }
  if (message.rpc !== 'response') return;

  pending.delete(message.id);
  if (message.error !== undefined) {
    request.reject(new Error(message.error));
  } else {
    request.resolve(message.result);
  }
});

export function call<K extends MethodName>(
  method: K,
  ...params: Parameters<Methods[K]>
): Promise<Awaited<ReturnType<Methods[K]>>> {
  return send(method, params);
}

export function publishGitHub(
  settings: Parameters<Methods['publishToGitHub']>[0],
  files: Parameters<Methods['publishToGitHub']>[1],
  onStep: (step: PublishStep) => void,
): Promise<ReturnType<Methods['publishToGitHub']>> {
  return send('publishToGitHub', [settings, files], onStep);
}

function send<K extends MethodName>(
  method: K,
  params: Parameters<Methods[K]>,
  onStep?: (step: PublishStep) => void,
): Promise<Awaited<ReturnType<Methods[K]>>> {
  const id = nextId++;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve: resolve as (value: unknown) => void, reject, onStep });
    parent.postMessage({ pluginMessage: { rpc: 'request', id, method, params } }, '*');
  });
}
