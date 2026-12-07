import type { RepoSettings } from '../github/settings';
import type { Destination, Prefs } from '../shared/messages';

const KEYS = { settings: 'github-settings', token: 'github-token', destination: 'destination' } as const;

export async function loadPrefs(): Promise<Pick<Prefs, 'settings' | 'destination' | 'hasToken'>> {
  const [settings, destination, token] = await Promise.all([
    figma.clientStorage.getAsync(KEYS.settings),
    figma.clientStorage.getAsync(KEYS.destination),
    loadToken(),
  ]);

  return {
    settings: (settings as RepoSettings | undefined) ?? null,
    destination: destination === 'github' ? 'github' : 'computer',
    hasToken: token !== null,
  };
}

export const saveSettings = (settings: RepoSettings) => figma.clientStorage.setAsync(KEYS.settings, settings);

export async function loadToken(): Promise<string | null> {
  const token: unknown = await figma.clientStorage.getAsync(KEYS.token);
  return typeof token === 'string' && token.trim() !== '' ? token : null;
}

export const saveToken = (token: string) => figma.clientStorage.setAsync(KEYS.token, token);

export const forgetToken = () => figma.clientStorage.deleteAsync(KEYS.token);

export const saveDestination = (destination: Destination) => figma.clientStorage.setAsync(KEYS.destination, destination);
