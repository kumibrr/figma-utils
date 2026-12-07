import { useCallback, useEffect, useState } from 'preact/hooks';

import { buildExport } from '../core/build-export';
import { inferScopes } from '../core/infer-scopes';
import type { Prefs } from '../shared/messages';
import { ExportView } from './ExportView';
import { call } from './rpc';
import { SettingsView } from './SettingsView';
import { errorBanner, type Build } from './state';

export function App() {
  const [build, setBuild] = useState<Build>({ status: 'loading' });
  const [prefs, setPrefs] = useState<Prefs | null>(null);
  const [prefsError, setPrefsError] = useState<string | null>(null);
  const [view, setView] = useState<'export' | 'settings'>('export');

  const baseFontSize = prefs?.baseFontSize;
  const sizeUnit = prefs?.sizeUnit;

  const refresh = useCallback(async () => {
    setBuild({ status: 'loading' });
    try {
      const snapshot = await call('getSnapshot');
      const result = buildExport(snapshot, { baseFontSize, sizeUnit });
      const fixes = inferScopes(snapshot);
      setBuild({ status: 'ready', result, fixes });
      return { result, fixes };
    } catch (error) {
      setBuild({ status: 'failed', message: error instanceof Error ? error.message : String(error) });
      return null;
    }
  }, [baseFontSize, sizeUnit]);

  useEffect(() => {
    void call('getPrefs').then(setPrefs, (error: unknown) => setPrefsError(errorBanner(error).text));
  }, []);

  // Builds once the export settings are known, and again whenever they change.
  useEffect(() => {
    if (baseFontSize !== undefined) void refresh();
  }, [refresh]);

  if (prefsError !== null) {
    return <p class="danger view" role="alert">Couldn't load preferences. Reopen TokenSync to try again. {prefsError}</p>;
  }
  if (!prefs) {
    return <p class="muted view">Loading…</p>;
  }

  function updatePrefs(changes: Partial<Prefs>) {
    setPrefs((current) => current && { ...current, ...changes });
  }

  return view === 'settings' ? (
    <SettingsView
      prefs={prefs}
      onPrefs={updatePrefs}
      onDone={() => setView('export')}
    />
  ) : (
    <ExportView
      build={build}
      prefs={prefs}
      refresh={refresh}
      onPrefs={updatePrefs}
      openSettings={() => setView('settings')}
    />
  );
}
