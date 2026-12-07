import { useEffect, useRef, useState } from 'preact/hooks';

import { ownersOf, reposOf, type Repo } from '../github/browse';
import type { SizeUnit } from '../core/tokens';
import { normalizeSettings, validateSettings } from '../github/settings';
import type { Prefs } from '../shared/messages';
import { Spinner } from './icons';
import { call } from './rpc';
import {
  baseFontSizeExample,
  cancelReplace,
  errorBanner,
  initialPick,
  initialTokenField,
  isNewBranch,
  parseBaseFontSize,
  startReplace,
  tokenToConnect,
  type TokenField,
} from './state';

const TOKEN_HELP_URL = 'https://github.com/settings/personal-access-tokens/new';
const PRIVACY_URL = 'https://github.com/kumibrr/figma-utils/blob/main/packages/figma-plugin/README.md#privacy';

type Props = {
  prefs: Prefs;
  onPrefs: (changes: Partial<Prefs>) => void;
  onDone: () => void;
};
type List<T> = { kind: 'idle' } | { kind: 'loading' } | { kind: 'ready'; items: T[] } | { kind: 'error'; message: string };
type Status = { kind: 'idle' } | { kind: 'checking' } | { kind: 'forgetting' } | { kind: 'error'; messages: string[] };

const message = (error: unknown) => errorBanner(error).text;

export function SettingsView({ prefs, onPrefs, onDone }: Props) {
  const [token, setToken] = useState<TokenField>(initialTokenField(prefs.hasToken));
  const [repos, setRepos] = useState<List<Repo>>({ kind: 'idle' });
  const [owner, setOwner] = useState<string | null>(null);
  const [repo, setRepo] = useState<string | null>(null);
  const [missing, setMissing] = useState<string | null>(null);
  const [branches, setBranches] = useState<List<string>>({ kind: 'idle' });
  const [base, setBase] = useState(prefs.settings?.base ?? '');
  const [folder, setFolder] = useState(prefs.settings?.folder ?? 'tokens');
  const [status, setStatus] = useState<Status>({ kind: 'idle' });
  const [fontSize, setFontSize] = useState(String(prefs.baseFontSize));

  // Only the latest branch request may update the list.
  const branchRequest = useRef(0);

  const repoList = repos.kind === 'ready' ? repos.items : [];
  const owners = ownersOf(repoList);
  const ownerRepos = owner ? reposOf(repoList, owner) : [];
  const selected = ownerRepos.find((candidate) => candidate.name === repo) ?? null;
  const branchNames = branches.kind === 'ready' ? branches.items : [];
  const connecting = token.mode === 'entering' && repos.kind === 'loading';
  const saving = status.kind === 'checking';
  const forgetting = status.kind === 'forgetting';
  const credentialBusy = saving || forgetting || repos.kind === 'loading';
  const locked = saving || forgetting || token.mode === 'entering' || repos.kind !== 'ready';
  const canSave = !locked && selected !== null && branches.kind === 'ready';

  /** Saved on its own, so exporting to this computer doesn't need GitHub set up. */
  async function onSizeUnit(value: SizeUnit) {
    if (value === prefs.sizeUnit) {
      return;
    }
    try {
      await call('saveSizeUnit', value);
      onPrefs({ sizeUnit: value });
    } catch (error) {
      setStatus({ kind: 'error', messages: [message(error)] });
    }
  }

  /** Saved on its own, so exporting to this computer doesn't need GitHub set up. */
  async function onBaseFontSize() {
    const value = parseBaseFontSize(fontSize);
    if (value === null || value === prefs.baseFontSize) {
      return;
    }
    try {
      await call('saveBaseFontSize', value);
      onPrefs({ baseFontSize: value });
    } catch (error) {
      setStatus({ kind: 'error', messages: [message(error)] });
    }
  }

  function onRepo(name: string) {
    setRepo(name);
    setMissing(null);
    const target = ownerRepos.find((candidate) => candidate.name === name);
    if (target) {
      setBase(target.defaultBranch);
      void loadBranches(target);
    }
  }

  async function loadBranches(target: Repo) {
    const request = ++branchRequest.current;
    setBranches({ kind: 'loading' });
    try {
      const items = await call('listGitHubBranches', target.owner, target.name);
      if (request === branchRequest.current) setBranches({ kind: 'ready', items });
    } catch (error) {
      if (request === branchRequest.current) setBranches({ kind: 'error', message: message(error) });
    }
  }

  /** Loads repositories with the saved or replacement token, then restores the destination choices. */
  async function loadRepos(draft?: string): Promise<boolean> {
    setRepos({ kind: 'loading' });
    try {
      const items = draft === undefined ? await call('listGitHubRepos') : await call('connectGitHub', draft);
      setRepos({ kind: 'ready', items });

      const current = owner && repo ? { repository: `${owner}/${repo}`, base, folder } : prefs.settings;
      const pick = initialPick(items, current);
      setOwner(pick.owner);
      setMissing(pick.missing);
      const target = items.find((candidate) => candidate.owner === pick.owner && candidate.name === pick.repo) ?? null;
      setRepo(target?.name ?? null);
      if (target) {
        setBase(pick.missing === null && current ? current.base : target.defaultBranch);
        void loadBranches(target);
      } else {
        branchRequest.current++;
        setBranches({ kind: 'idle' });
      }
      return true;
    } catch (error) {
      setRepos({ kind: 'error', message: message(error) });
      return false;
    }
  }

  useEffect(() => {
    if (prefs.hasToken) void loadRepos();
  }, []);

  async function onContinue() {
    if (connecting) return;
    const draft = tokenToConnect(token);
    if (!draft) {
      setRepos({ kind: 'error', message: 'Enter a token.' });
      return;
    }
    if (await loadRepos(draft)) {
      onPrefs({ hasToken: true });
      setToken({ mode: 'connected' });
    }
  }

  function onKeepToken() {
    setToken(cancelReplace());
    // The previous lists are still in state unless the rejected draft replaced them.
    if (repos.kind !== 'ready') void loadRepos();
  }

  async function onForgetToken() {
    setStatus({ kind: 'forgetting' });
    try {
      await call('forgetGitHubToken');
      branchRequest.current++;
      setBranches({ kind: 'idle' });
      setRepos({ kind: 'idle' });
      setToken(initialTokenField(false));
      onPrefs({ hasToken: false });
      setStatus({ kind: 'idle' });
    } catch (error) {
      setStatus({ kind: 'error', messages: [message(error)] });
    }
  }

  function onOwner(value: string) {
    setOwner(value);
    setMissing(null);
    const list = reposOf(repoList, value);
    const only = list.length === 1 ? list[0] : null;
    setRepo(only?.name ?? null);
    if (only) {
      setBase(only.defaultBranch);
      void loadBranches(only);
    } else {
      branchRequest.current++;
      setBranches({ kind: 'idle' });
    }
  }

  async function onSave(event: Event) {
    event.preventDefault();
    if (!canSave || !selected) return;
    const settings = normalizeSettings({ repository: `${selected.owner}/${selected.name}`, base, folder });
    const problems = validateSettings(settings);
    if (problems.length > 0) {
      setStatus({ kind: 'error', messages: problems });
      return;
    }

    setStatus({ kind: 'checking' });
    try {
      const createFrom = isNewBranch(branchNames, settings.base) ? selected.defaultBranch : null;
      await call('saveGitHubSettings', settings, createFrom);
      onPrefs({ settings });
      onDone();
    } catch (error) {
      setStatus({ kind: 'error', messages: [message(error)] });
    }
  }

  return (
    <form class="view" onSubmit={(event) => void onSave(event)}>
      <header class="header">
        <h1 class="header__title">Settings</h1>
      </header>

      <div class="settings">
        <h2 class="settings__title">Export</h2>

        <div class="field">
          <span>Size unit</span>
          <div class="segmented" role="radiogroup" aria-label="Size unit">
            {(['rem', 'px'] as const).map((value) => (
              <button
                key={value}
                type="button"
                role="radio"
                aria-checked={prefs.sizeUnit === value}
                class={`segmented__option ${prefs.sizeUnit === value ? 'is-selected' : ''}`}
                disabled={!prefs.canEdit}
                onClick={() => void onSizeUnit(value)}
              >
                {value}
              </button>
            ))}
          </div>
        </div>

        <div class="field">
          <label class="field">
            <span>Base font size (px per rem)</span>
            <input
              type="number"
              min="0"
              step="any"
              inputMode="decimal"
              value={fontSize}
              disabled={!prefs.canEdit || prefs.sizeUnit === 'px'}
              onInput={(event) => setFontSize((event.currentTarget as HTMLInputElement).value)}
              onChange={() => void onBaseFontSize()}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  void onBaseFontSize();
                }
              }}
            />
          </label>
          {prefs.sizeUnit === 'px' ? (
            <p class="hint">
              Sizes are exported in pixels, as they are in Figma.{' '}
              {prefs.canEdit ? 'Saved in this file for everyone who exports it.' : "Saved in this file; Dev Mode can't change it."}
            </p>
          ) : parseBaseFontSize(fontSize) === null ? (
            <p class="danger">Enter a number of pixels greater than 0.</p>
          ) : (
            <p class="hint">
              Sizes are pixels in Figma and rem in the export. {baseFontSizeExample(parseBaseFontSize(fontSize)!)}{' '}
              {prefs.canEdit ? 'Saved in this file for everyone who exports it.' : "Saved in this file; Dev Mode can't change it."}
            </p>
          )}
        </div>

        <h2 class="settings__title">GitHub</h2>
        <p class="hint">
          GitHub is optional. Opening a pull request sends token files to the repository you choose.
          Anyone who can view that repository can read the export. TokenSync sends the access token
          directly to GitHub and saves it in Figma's local storage on this device.{' '}
          <button type="button" class="link" onClick={() => void call('openUrl', PRIVACY_URL)}>
            Data and privacy
          </button>
        </p>

        <div class="field">
          <span>Token</span>
          {token.mode === 'connected' ? (
            <div class="token-saved">
              <span class="muted">Token saved on this device</span>
              <div class="token-actions">
                <button type="button" class="button button--secondary" disabled={credentialBusy} onClick={() => setToken(startReplace())}>
                  Replace token
                </button>
                <button type="button" class="button button--secondary" disabled={credentialBusy} onClick={() => void onForgetToken()}>
                  Forget token
                </button>
              </div>
            </div>
          ) : (
            <>
              <div class="field__row">
                <input
                  type="password"
                  autocomplete="off"
                  aria-label="GitHub personal access token"
                  disabled={connecting}
                  value={token.draft}
                  placeholder="github_pat_…"
                  onInput={(event) => setToken({ ...token, draft: (event.currentTarget as HTMLInputElement).value })}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') {
                      event.preventDefault();
                      void onContinue();
                    }
                  }}
                />
                <button
                  type="button"
                  class="button button--secondary"
                  disabled={repos.kind === 'loading'}
                  onClick={() => void onContinue()}
                >
                  Continue
                </button>
              </div>
              <p class="hint">
                Create a fine-grained token with an expiration date. Select the destination repository and give{' '}
                <b>Contents</b> and <b>Pull requests</b> read and write access. For an organization repository,
                pick the organization as the resource owner.{' '}
                <button type="button" class="link" onClick={() => void call('openUrl', TOKEN_HELP_URL)}>
                  Create a token
                </button>
              </p>
              {token.canCancel && (
                <button type="button" class="link field__link" disabled={connecting} onClick={onKeepToken}>
                  Keep current token
                </button>
              )}
            </>
          )}
          {repos.kind === 'loading' && (
            <p class="hint">
              <Spinner /> Loading repositories…
            </p>
          )}
          {repos.kind === 'error' && <p class="danger">{repos.message}</p>}
        </div>

        <label class="field">
          <span>Owner</span>
          <select value={owner ?? ''} disabled={locked} onChange={(event) => onOwner((event.currentTarget as HTMLSelectElement).value)}>
            <option value="" disabled>
              {repos.kind === 'ready' && owners.length === 0 ? 'No repositories' : 'Choose an owner'}
            </option>
            {owners.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </label>

        <div class="field">
          <label class="field">
            <span>Repository</span>
            <select
              value={repo ?? ''}
              disabled={locked || !owner || ownerRepos.length === 0}
              onChange={(event) => onRepo((event.currentTarget as HTMLSelectElement).value)}
            >
              <option value="" disabled>
                Choose a repository
              </option>
              {ownerRepos.map((candidate) => (
                <option key={candidate.name} value={candidate.name}>
                  {candidate.name}
                </option>
              ))}
            </select>
          </label>
          {!locked && owner && ownerRepos.length === 0 && (
            <p class="danger">The token can't push to any repository of {owner}.</p>
          )}
          {!locked && missing && <p class="danger">{missing} isn't available with this token — pick a repository.</p>}
        </div>

        <div class="field">
          <label class="field">
            <span>Base branch</span>
            <input
              list="branches"
              value={base}
              disabled={locked || !selected}
              onInput={(event) => setBase((event.currentTarget as HTMLInputElement).value)}
            />
          </label>
          <datalist id="branches">
            {branchNames.map((name) => (
              <option key={name} value={name} />
            ))}
          </datalist>
          {!locked && selected && branches.kind === 'loading' && (
            <p class="hint">
              <Spinner /> Loading branches…
            </p>
          )}
          {!locked && selected && branches.kind === 'error' && <p class="danger">{branches.message}</p>}
          {!locked && selected && branches.kind === 'ready' && isNewBranch(branchNames, base) && (
            <p class="hint">
              New branch — will be created from <b>{selected.defaultBranch}</b>.
            </p>
          )}
        </div>

        <label class="field">
          <span>Folder</span>
          <input value={folder} disabled={locked || !selected} onInput={(event) => setFolder((event.currentTarget as HTMLInputElement).value)} />
        </label>
      </div>

      {status.kind === 'error' && (
        <ul class="banner banner--error" role="alert">
          {status.messages.map((text) => (
            <li key={text}>{text}</li>
          ))}
        </ul>
      )}

      <footer class="footer">
        <button type="button" class="button button--secondary" disabled={connecting || saving || forgetting} onClick={onDone}>
          Back
        </button>
        <button type="submit" class="button button--primary" disabled={!canSave}>
          {saving ? 'Checking…' : 'Save'}
        </button>
      </footer>
    </form>
  );
}
