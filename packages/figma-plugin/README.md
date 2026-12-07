# <img src="assets/icon.svg" alt="" width="32" height="32"> TokenSync (Figma plugin)

Exports the current file's local Figma variables as W3C DTCG design tokens — downloaded
to your computer or opened as a pull request on GitHub. Works in the normal editor and
in Dev Mode. Output is byte-identical to [`css-to-dtcg`](../css-to-dtcg).

## Output

- One set per collection (single mode) or per mode (`<collection>/<mode>.json`), plus
  `$themes.json` (one theme per mode of every multi-mode collection).
- Token types come from variable scopes: colours → `color`; numbers with the Font weight
  scope → `fontWeight`, numbers with any other scope → `dimension` (rem, see below), except numbers
  scoped only to Opacity, which are unsupported; strings with the Font family scope → `fontFamily`. A number left on "All scopes" (or none) is an error,
  because Figma's Import mode drops the Font weight scope and it could be a weight.
  The fallback stack comes from the variable's **Web code syntax**, e.g. `'Roboto Slab', serif`.
- Missing scopes don't have to be set by hand. For every number or string on "All scopes"
  (or none), the plugin suggests specific scopes and **Apply scopes** writes the ticked ones
  to Figma as a single undo step. The first of these that gives an answer wins:
  1. words in the variable's name, 2. words in its Web code syntax, 3. the scopes of the
  variables it aliases, 4. words in its collection's name, 5. for numbers, a value of
  100–900 in steps of 100 in every mode (Font weight), else every size scope. A string with no
  hint gets no suggestion.

  | Words (first match wins) | Scope |
  | --- | --- |
  | weight | Font weight |
  | line height, leading | Line height |
  | letter spacing, tracking, kerning | Letter spacing |
  | paragraph spacing / paragraph indent, indent | Paragraph spacing / indent |
  | font, text or type size; size in a font/text/type/typography path | Font size |
  | radius, radii, rounded, corner | Corner radius |
  | opacity, alpha | Opacity |
  | border, stroke | Stroke |
  | blur, shadow, elevation, spread | Effects |
  | gap, space, spacing, padding, margin, inset, gutter | Gap |
  | width, height, size, icon, avatar | Width and height |
  | style (strings) | Font style |
  | family, font, typeface, or a CSS font stack (strings) | Font family |
  | content, copy, label, text, message, placeholder (strings) | Text content |

  The export stays blocked until the scopes are in Figma. Opacity, Font style and Text content
  are marked "can't be exported": applying them fixes Figma, but the export still refuses them.
  Dev Mode can't change the file, so there the suggestions are shown but can't be applied.
- Sizes are pixels in Figma and rem in the export: the value is divided by the **base font
  size** in settings (default 16, so 14 → `0.875rem`). It is saved in the Figma file, so
  everyone exporting that file gets the same rem; Dev Mode shows it but can't change it. Use the same value as `css-to-dtcg --base-font-size` so a round trip is exact.
- Local aliases stay references (`{primitives.gray.900}`). An alias to a library variable
  exports as a literal using the library collection's default mode. If Figma can't resolve
  the value, TokenSync reports the affected variable and mode.
- Any problem blocks the export and every problem is listed.

## GitHub

The plugin defaults to downloading to your computer until you choose a destination. To
publish to GitHub, choose the GitHub destination and select **Connect GitHub**, or open
Settings with the gear icon. Create an expiring fine-grained personal access token. Set
the repository's owner or organization as the resource owner. Under **Only select
repositories**, grant access to the repository you plan to export to. Set **Contents**
and **Pull requests** to **Read and write**.
[GitHub's guide to creating tokens](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens)

Paste the token in Settings, then choose the owner, repository, base branch and folder.
Typing a new base branch name creates the branch from the repository's default branch on
**Save**. **Open GitHub PR** replaces the target folder in one commit on a branch named
`styles/figma-export-<UTC timestamp>` and opens a pull request. If the export matches
the base branch, TokenSync creates no commit, export branch or pull request.

Settings shows **Token saved on this device** after GitHub accepts the token. TokenSync
reuses it when you reopen the plugin. **Replace token** keeps the saved token if GitHub
rejects the replacement. **Forget token** removes the local copy and keeps the configured
destination. To revoke the token on GitHub, delete it there.
[GitHub's guide to deleting tokens](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens#deleting-a-personal-access-token)

## Privacy

**Download** generates DTCG files inside the plugin and saves them to your computer
without making a network request. Downloaded files remain on your computer until you
remove them. TokenSync has no operator-hosted backend and collects no analytics or
telemetry.

GitHub is optional. TokenSync sends your personal access token only to
`api.github.com` over HTTPS. Opening Settings with a saved token refreshes the GitHub
repository and branch lists. The plugin's main code makes authenticated requests and
keeps the saved token out of the user interface. When you choose **Open GitHub PR**, TokenSync sends the
generated DTCG files to the repository and folder in Settings so GitHub can commit them
and open a pull request. The files include variable, collection and mode names, token
values and alias references, resolved values from referenced library variables,
variable descriptions, and theme metadata. Web code syntax can contribute to the
exported font-family fallback stack. The PR lists changed paths and omits the Figma
file title and Figma user name. GitHub associates the activity with your GitHub account.

GitHub stores the export in the selected repository's Git objects, export branch and
pull request. People with access to a private repository can read the export. Anyone
can read it in a public repository. Closing a pull request or deleting a file can leave
copies in Git history, pull request diffs, forks, or clones. The repository owner
manages access and retention in GitHub, subject to GitHub's policies.
[GitHub Privacy Statement](https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement)
and [GitHub's guidance on removing data from a repository](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/removing-sensitive-data-from-a-repository).

TokenSync saves the token under `github-token` in Figma's `clientStorage` on your
device. Figma scopes that storage to your user ID and the plugin ID. Figma documents it
as local storage and offers no secure-keychain guarantee. TokenSync adds no encryption.
The token remains there until you replace it, forget it, or clear the local storage.
TokenSync reuses tokens saved by earlier releases under the same plugin ID.
[Figma clientStorage documentation](https://developers.figma.com/docs/plugins/api/figma-clientStorage/)
and [Figma's guidance on saving access tokens locally](https://developers.figma.com/docs/plugins/oauth-with-plugins/#saving-the-access-token-locally).

Figma's `clientStorage` also remembers your repository, base branch, folder and export
destination between runs. Size unit and base font size are saved as shared settings in
the current Figma file so people exporting that file use the same units.

## Develop

    pnpm install
    pnpm --filter css-to-dtcg build
    pnpm --filter tokensync build   # dist/code.js + dist/index.html
    pnpm --filter tokensync test

Import `manifest.json` in Figma desktop (Plugins → Development → Import plugin from
manifest…). See [the manual test and Figma security disclosure guidance](docs/manual-test.md)
before publishing.

## Update the Community listing

Publish updates under the existing TokenSync plugin ID so existing installations retain
their saved token and export preferences. Follow the [Community update and
disclosure instructions](docs/manual-test.md#resubmit-the-community-listing).

## Publish a separate organization plugin

1. In Figma, Plugins → Development → the plugin → **Publish**. Figma assigns a plugin id;
   put it in `manifest.json` `"id"` (replacing `export-design-tokens-dev`) and commit.
2. Choose your organization as the audience (not Community).
3. Upload `assets/icon-128.png` as the plugin icon (Figma asks for 128 × 128). It's
   rendered from `assets/icon.svg`, the source the plugin UI uses.
