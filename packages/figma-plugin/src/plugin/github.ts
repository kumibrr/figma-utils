import type { ExportFile } from '../core/files';
import { createBranch, listBranches, listRepos } from '../github/browse';
import { createClient } from '../github/client';
import { publish, type PublishStep } from '../github/publish';
import { checkSettings, normalizeSettings, parseRepository, validateSettings, type RepoSettings } from '../github/settings';
import { loadToken, saveSettings, saveToken } from './storage';

async function savedClient() {
  const token = await loadToken();
  if (token === null) throw new Error('Connect to GitHub in Settings.');
  return createClient(token);
}

export async function connectGitHub(input: string) {
  const token = input.trim();
  if (!token) throw new Error('Enter a token.');
  const repos = await listRepos(createClient(token));
  await saveToken(token);
  return repos;
}

export async function listGitHubRepos() {
  return listRepos(await savedClient());
}

export async function listGitHubBranches(owner: string, name: string) {
  const target = parseRepository(`${owner}/${name}`);
  if (!target) throw new Error('Repository must look like owner/repo.');
  return listBranches(await savedClient(), target.owner, target.repo);
}

export async function saveGitHubSettings(input: RepoSettings, createFrom: string | null) {
  const settings = normalizeSettings(input);
  const problems = validateSettings(settings);
  if (problems.length > 0) throw new Error(problems[0]);

  const client = await savedClient();
  if (createFrom !== null) {
    const { owner, repo } = parseRepository(settings.repository)!;
    await createBranch(client, owner, repo, settings.base, createFrom);
  }
  await checkSettings(client, settings);
  await saveSettings(settings);
}

export async function publishToGitHub(settings: RepoSettings, files: ExportFile[], onStep: (step: PublishStep) => void) {
  return publish(await savedClient(), settings, { files, now: new Date() }, onStep);
}
