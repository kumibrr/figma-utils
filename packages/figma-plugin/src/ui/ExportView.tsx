import { useState } from 'preact/hooks';

import type { BuildResult } from '../core/build-export';
import type { ExportFile } from '../core/files';
import type { ScopeFix } from '../core/infer-scopes';
import type { PublishStep } from '../github/publish';
import type { Destination, Prefs } from '../shared/messages';
import { downloadFile, downloadZip } from './download';
import { ErrorList } from './ErrorList';
import { ExportButton } from './ExportButton';
import { FileList } from './FileList';
import { GearIcon, RefreshIcon, Spinner } from './icons';
import { ResultBanner } from './ResultBanner';
import { call, publishGitHub } from './rpc';
import { ScopeFixes } from './ScopeFixes';
import {
  appliedBanner,
  errorBanner,
  exportAction,
  exportBlocker,
  freshFile,
  previewFiles,
  resultBanner,
  STEP_TEXT,
  uncoveredErrors,
  type Banner,
  type Build,
  type Format,
} from './state';

type Props = {
  build: Build;
  prefs: Prefs;
  refresh: () => Promise<{ result: BuildResult; fixes: ScopeFix[] } | null>;
  onPrefs: (changes: Partial<Prefs>) => void;
  openSettings: () => void;
};

export function ExportView({ build, prefs, refresh, onPrefs, openSettings }: Props) {
  const [format, setFormat] = useState<Format>('multiple');
  const [step, setStep] = useState<PublishStep | null>(null);
  const [banner, setBanner] = useState<Banner | null>(null);
  const [applying, setApplying] = useState(false);
  const [unticked, setUnticked] = useState<Set<string>>(new Set());

  const blocker = exportBlocker(build, step !== null);
  const errors = build.status === 'ready' ? uncoveredErrors(build.result.errors, build.fixes) : [];
  const githubTarget = prefs.destination === 'github' && prefs.hasToken ? prefs.settings : null;

  async function onExport() {
    setBanner(null);
    if (githubTarget !== null) setStep('reading');
    try {
      const fresh = await refresh();
      if (!fresh || exportBlocker({ status: 'ready', ...fresh }, false)) return;

      const action = exportAction({
        destination: prefs.destination,
        format,
        result: fresh.result,
        settings: prefs.settings,
        hasToken: prefs.hasToken,
      });

      if (action.kind === 'open-settings') return openSettings();
      if (action.kind === 'download-zip') return downloadZip(action.files);
      if (action.kind === 'download-file') return downloadFile(action.file);
      if (githubTarget === null) return openSettings();

      const result = await publishGitHub(githubTarget, action.files, setStep);
      setBanner(resultBanner(result));
    } catch (error) {
      setBanner(errorBanner(error));
    } finally {
      setStep(null);
    }
  }

  /** Row downloads re-read the variables too, so an open window never exports stale data. */
  async function onDownloadRow(file: ExportFile) {
    setBanner(null);
    const fresh = await refresh();
    if (!fresh || exportBlocker({ status: 'ready', ...fresh }, false)) {
      return;
    }
    const current = freshFile(fresh.result, format, file.path);
    if (current) {
      downloadFile(current);
    } else {
      setBanner({ kind: 'error', text: `${file.path} is no longer part of the export.` });
    }
  }

  async function onApplyScopes(fixes: ScopeFix[]) {
    setBanner(null);
    setApplying(true);
    try {
      const count = await call('applyScopes', fixes.map(({ variableId, scopes }) => ({ variableId, scopes })));
      await refresh();
      setBanner(appliedBanner(count));
    } catch (error) {
      setBanner(errorBanner(error));
    } finally {
      setApplying(false);
    }
  }

  function onToggleFix(variableId: string) {
    const next = new Set(unticked);
    if (!next.delete(variableId)) next.add(variableId);
    setUnticked(next);
  }

  function onDestination(destination: Destination) {
    onPrefs({ destination });
    void call('saveDestination', destination);
  }

  return (
    <div class="view">
      <div class="header">
        <div class="segmented" role="radiogroup" aria-label="Format">
          {(['single', 'multiple'] as const).map((value) => (
            <button
              key={value}
              role="radio"
              aria-checked={format === value}
              class={`segmented__option ${format === value ? 'is-selected' : ''}`}
              onClick={() => setFormat(value)}
            >
              {value === 'single' ? 'Single file' : 'Multiple files'}
            </button>
          ))}
        </div>
        <button class="icon-button" aria-label="Settings" title="Settings" disabled={step !== null} onClick={openSettings}>
          <GearIcon />
        </button>
      </div>

      <div class="preview-header">
        <h2 class="preview-header__title">Preview</h2>
        <button class="icon-button" aria-label="Refresh" title="Refresh" onClick={() => void refresh()}>
          <RefreshIcon />
        </button>
      </div>

      <div class="preview">
        {build.status === 'loading' && (
          <p class="muted">
            <Spinner /> Reading variables…
          </p>
        )}
        {build.status === 'failed' && <p class="danger">Couldn't read variables: {build.message}</p>}
        {build.status === 'ready' && build.fixes.length > 0 && (
          <ScopeFixes
            fixes={build.fixes}
            unticked={unticked}
            canEdit={prefs.canEdit}
            applying={applying}
            onToggle={onToggleFix}
            onApply={(fixes) => void onApplyScopes(fixes)}
          />
        )}
        {errors.length > 0 && <ErrorList errors={errors} />}
        {build.status === 'ready' && build.result.errors.length === 0 && build.result.sets.length === 0 && (
          <p class="muted">No local variables in this file.</p>
        )}
        {build.status === 'ready' && build.result.errors.length === 0 && build.result.sets.length > 0 && (
          <FileList files={previewFiles(build.result, format)} onDownload={(file) => void onDownloadRow(file)} />
        )}
      </div>

      {banner && <ResultBanner banner={banner} onOpen={(url) => void call('openUrl', url)} />}

      {githubTarget && (
        <p id="github-export-details" class="hint export-details">
          Sends token JSON, including variable values and descriptions, to <b>{githubTarget.repository}</b>.
          The pull request proposes replacing files in <b>{githubTarget.folder}/</b> on <b>{githubTarget.base}</b>.
        </p>
      )}
      <footer class="footer">
        <button class="button button--secondary" onClick={() => void call('close')}>
          Cancel
        </button>
        <ExportButton
          destination={prefs.destination}
          format={format}
          githubReady={githubTarget !== null}
          disabled={blocker !== null}
          busyText={step ? STEP_TEXT[step] : null}
          onExport={() => void onExport()}
          onDestination={onDestination}
        />
      </footer>
    </div>
  );
}
