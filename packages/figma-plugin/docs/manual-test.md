# Manual test — TokenSync

Run in Figma desktop after `pnpm --filter tokensync build`, with the plugin imported
from `packages/figma-plugin/manifest.json`.

## Setup

- [ ] Import the Lumen Academy collections as described in `examples/lumen-academy/README.md`
      (including Web code syntax for the three font families), without setting the Font weight scopes.
- [ ] The export is blocked with "4 variables have no scope" under `typography`: `weight/regular`,
      `weight/medium`, `weight/bold` and `weight/title`, each "→ Font weight (name)". No other errors are listed.
- [ ] Untick `weight/title`: the button reads "Apply 3 scopes". Tick it again and click "Apply 4 scopes":
      the banner says "Set the scopes of 4 variables", the file list appears, and Local variables
      shows only "Font weight" for the four weights.
- [ ] ⌘Z / Ctrl+Z in Figma puts all four back on "All scopes"; refresh shows the suggestions again.
      Apply them again.
- [ ] Set `size/m` and `leading/m` to "All scopes", refresh: they are suggested "Font size (name)" and
      "Line height (name)". After applying, they show only that scope and the export still equals `tokens/`.
- [ ] Add a number `opacity/50` = 0.5 on "All scopes", refresh: it is suggested
      "Opacity (name; can't be exported)". After applying, the error list shows "opacity variables are
      not supported". Delete it.

## Normal editor

- [ ] The window opens with "Multiple files" selected and lists `primitives.json`,
      `semantic/brand/{nova,orbit,ember}.json`, `semantic/theme/{light,dark}.json`,
      `typography.json`, `$themes.json`.
- [ ] "Single file" lists only `tokens.json`.
- [ ] With no destination preference, "Export to this computer" is selected and the main action
      is "Download." Clicking a row downloads that file alone.
- [ ] "Download" saves `tokens.json` in Single file mode and `tokens.zip` in Multiple files mode.
      The unzipped `tokens/` equals `examples/lumen-academy/tokens/` (`diff -r`).
- [ ] Open the plugin, refresh, go to Settings without connecting, and download in both formats.
      Confirm the plugin makes zero requests to `api.github.com`.
- [ ] Select "Export to GitHub repo," then switch back to "Export to this computer."
- [ ] Close and reopen the plugin: "Export to this computer" is still selected.
- [ ] Add a BOOLEAN variable to `semantic/theme`, refresh: the error list shows it once, Export is disabled.
      Delete it, refresh: the file list is back.
- [ ] Alias a local color variable to a published library color with different values in two modes.
      Refresh and export. The local token contains the library's default-mode color.
- [ ] A file with no local variables shows "No local variables in this file." and Export is disabled.
- [ ] Settings → Base font size shows 16 on first run. Set it to 10: the preview rebuilds and
      `typography.size.s` (14 in Figma) exports as `1.4rem`. `0` or an empty field shows an error and isn't saved.
      Close and reopen the plugin: 10 is kept. Another file still shows 16. Set it back to 16.

## GitHub

- [ ] With GitHub selected and nothing configured, "Connect GitHub" opens Settings.
      Before connecting, confirm the Settings disclosure describes the GitHub transfer, same-device
      token storage and repository visibility. Open the Privacy link and confirm it lands on the
      README's Privacy section.
- [ ] Only the token step is enabled. Enter a wrong token and choose Continue. Confirm "GitHub rejected
      the token." appears under the field and the other steps stay disabled.
- [ ] In a test repository, enter an expiring fine-grained token scoped to that repository with Contents
      and Pull requests read/write. Continue (or Enter) shows "Token saved on this device" and fills Owner.
      Only repositories the token can push to are listed. A single owner or repository is selected automatically.
- [ ] Picking a repository fills Base branch with its default branch and suggests its branches.
      Save is unavailable until the branch lookup finishes. While Save checks the destination,
      the GitHub settings and token cannot be changed.
- [ ] Typing a name that isn't a branch shows "New branch — will be created from <default>". Save creates it on
      GitHub from the default branch and returns to the export view.
- [ ] Picking an existing branch and saving returns to the export view without creating anything.
- [ ] Reopening Settings pre-selects the saved owner, repository, base branch and folder and shows
      "Token saved on this device" in place of the token. Confirm the plugin only returns token
      status to the UI and sends the token only to `api.github.com` over HTTPS.
- [ ] With a saved repository the token can no longer reach, the owner stays selected and the flow says
      "<owner/repo> isn't available with this token — pick a repository."
- [ ] "Replace token" shows an empty field and disables the other steps. Reject a replacement token, then
      choose "Keep current token." Confirm the connection and previous choices are restored and publishing works.
- [ ] Before sending the export, confirm the GitHub export view identifies the configured destination and
      explains that it will send Figma-derived design tokens to GitHub.
- [ ] "Open GitHub PR" shows the steps, then "PR #N opened" with Open. The PR is on
      `styles/figma-export-<UTC timestamp>` and titled `chore(tokens): export from Figma`.
      Settings is disabled while publication is in progress.
      The target folder contains exactly the exported files, with stale files deleted. Confirm the body lists
      changed paths and check that the Figma file title and Figma user name are absent from the PR and commit text.
- [ ] Export again without changes. Confirm "No changes vs main" for a `main` base and check that
      GitHub creates no new export branch or PR.
- [ ] While connected, download a preview row and select the computer destination for a full download.
      Both downloads work without making any GitHub requests.
- [ ] Return to the GitHub destination, close the plugin and reopen it on the same device. The
      button still says "Open GitHub PR." Confirm reopening and refreshing the preview make no
      GitHub requests. Open Settings or publish and confirm the saved token works without re-entry.
- [ ] In Settings, choose "Forget token." Confirm the `github-token` entry is removed from
      `figma.clientStorage`. Close and reopen the plugin. GitHub is still selected and the button
      says "Connect GitHub." Reconnect with the same test token to confirm it was not revoked and
      that the saved repository, base branch and folder are restored.
- [ ] For an upgrade test, use the same local plugin ID to store a test token and the GitHub destination
      in a pre-update build. Run the new build and confirm it reuses the saved token and retains the
      destination, repository, base branch and folder. Repeat with the computer destination and confirm
      it stays selected.

## Dev Mode

- [ ] Switch to Dev Mode, run the plugin from the Plugins tab: the same window, file list and downloads work.
- [ ] Publishing a PR from Dev Mode works.
- [ ] With a weight back on "All scopes", Dev Mode lists the suggestion but its checkbox and
      "Apply" are disabled, with a note to open the file in the editor.
- [ ] Settings in Dev Mode show the file's base font size, disabled, with "Dev Mode can't change it."

## Raw snapshot shortcut

- [ ] Press Alt+Shift+S in the plugin window. Confirm it produces no snapshot download or console output.

## Figma security disclosure

Use the following suggested responses after testing the build you plan to release.
[Figma security disclosure principles](https://help.figma.com/hc/en-us/articles/16354660649495-Security-disclosure-principles)

1. **Operator-hosted backend (including 1b and 1c).** No. TokenSync runs inside Figma.
   The backend vulnerability process and accreditation fields are inapplicable because the operator
   hosts no service.
2. **Third-party network requests.** Yes, for the optional GitHub workflow. TokenSync connects
   directly to `https://api.github.com` over HTTPS. It uses a GitHub token to authenticate, look
   up repositories and branches, and configure the destination. It sends the generated DTCG files
   when the user chooses to open a PR because GitHub needs the files to commit them to the
   selected repository. The files include variable, collection and mode names, token values,
   resolved library alias values, descriptions and theme metadata. Web code syntax can contribute
   to font-family values. Local download makes no network requests.
3. **User authentication (including 3b).** Yes, for GitHub only. Users provide a GitHub
   fine-grained personal access token. GitHub validates it. The plugin saves it under
   `github-token` in Figma's user- and plugin-scoped `clientStorage` on the same device.
   Figma documents this as local storage with no secure-keychain guarantee. TokenSync adds no
   encryption. The plugin's main code reads the saved value and sends it only to `api.github.com`
   over HTTPS. The UI receives only the token status. If GitHub rejects a replacement token,
   the previous one stays saved. Users can choose "Forget token" to remove the local copy while
   keeping their destination settings. Token revocation happens separately in GitHub.
   [Figma clientStorage documentation](https://developers.figma.com/docs/plugins/api/figma-clientStorage/)
   and [Figma's guidance on saving access tokens locally](https://developers.figma.com/docs/plugins/oauth-with-plugins/#saving-the-access-token-locally).
4. **Storage and access (including 4b and 4c).** Yes, when users choose an export destination.
   Local downloads stay on the user's computer. For GitHub publishing, GitHub stores token files
   in the chosen repository's Git objects, branch and PR. Authorized repository readers can
   access private exports. Public exports are visible to anyone. Retention follows the repository
   owner's settings and GitHub's policies. Git history, PR diffs, forks and clones can retain
   copies. Figma's local storage holds the GitHub token and destination settings. Shared plugin
   data in the current file holds the unit preferences. The same disclosure is linked from the
   GitHub setup in Settings.
   [TokenSync Privacy](../README.md#privacy)
5. **Updates.** Maintainers version and tag the source in GitHub. The release workflow builds and
   attaches the plugin ZIP to the GitHub release. Maintainers run this checklist in Figma desktop
   and publish plugin updates through Figma.

### Resubmit the Community listing

1. Make the README Privacy section available on GitHub and check the link from Settings.
2. In Figma desktop, open **Plugins → Manage plugins** for the existing TokenSync listing.
   If prompted to **Locate local version**, select the release build's manifest with the
   Community plugin ID `1692110898722036701`.
3. Select **Publish new version**, update the **Data security** form, and publish the update
   for Figma to review the disclosure.
   [Figma's plugin update instructions](https://help.figma.com/hc/en-us/articles/360042293714-Manage-classic-plugins-as-a-developer)
