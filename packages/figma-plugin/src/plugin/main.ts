import type { PublishStep } from '../github/publish';
import type { Methods, RpcPublishProgress, RpcRequest, RpcResponse } from '../shared/messages';
import { applyScopes, canEdit } from './scopes';
import { readSnapshot } from './snapshot';
import { loadBaseFontSize, loadSizeUnit, saveBaseFontSize, saveSizeUnit } from './file-settings';
import { connectGitHub, listGitHubBranches, listGitHubRepos, publishToGitHub, saveGitHubSettings } from './github';
import { forgetToken, loadPrefs, saveDestination } from './storage';

type Handlers = {
  [K in keyof Methods]: (
    ...params: [...Parameters<Methods[K]>, (step: PublishStep) => void]
  ) => ReturnType<Methods[K]> | Promise<ReturnType<Methods[K]>>;
};

const handlers: Handlers = {
  getSnapshot: () => readSnapshot(),
  applyScopes: (changes) => applyScopes(changes),
  getPrefs: async () => ({ ...(await loadPrefs()), sizeUnit: loadSizeUnit(), baseFontSize: loadBaseFontSize(), canEdit: canEdit() }),
  connectGitHub,
  forgetGitHubToken: forgetToken,
  listGitHubRepos,
  listGitHubBranches,
  saveGitHubSettings,
  publishToGitHub,
  saveDestination: (destination) => saveDestination(destination),
  saveSizeUnit: (sizeUnit) => saveSizeUnit(sizeUnit),
  saveBaseFontSize: (baseFontSize) => saveBaseFontSize(baseFontSize),
  openUrl: (url) => figma.openExternal(url),
  close: () => figma.closePlugin(),
};

figma.showUI(__html__, { width: 360, height: 440, themeColors: true, title: 'TokenSync' });

figma.ui.onmessage = async (message: RpcRequest) => {
  if (message?.rpc !== 'request') {
    return;
  }

  const reply: RpcResponse = { rpc: 'response', id: message.id };
  try {
    if (!Object.prototype.hasOwnProperty.call(handlers, message.method)) throw new Error('Unknown plugin operation.');
    const handler = handlers[message.method] as (...params: unknown[]) => unknown;
    const onStep = (step: PublishStep) => {
      const progress: RpcPublishProgress = { rpc: 'publish-progress', id: message.id, step };
      figma.ui.postMessage(progress);
    };
    reply.result = await handler(...message.params, onStep);
  } catch (error) {
    reply.error = error instanceof Error ? error.message : String(error);
  }
  figma.ui.postMessage(reply);
};
