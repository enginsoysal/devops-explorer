# DevOps Explorer

**A straightforward, two-pane file uploader for Azure DevOps.** Local files on the left. Your destination on the right. Review, upload, done.

DevOps Explorer is fully open source under the [MIT License](LICENSE). Version **0.4.1** focuses on file transfers, without an editor, telemetry, ads, or an installed background service.

![DevOps Explorer desktop interface](docs/images/desktop.png)

*Current interface with fictional demo data and a sanitized local path. No customer files or real account details are shown.*

<details>
<summary>More screenshots: upload review and transfer diagnostics</summary>

**Review the destination and verified uploader before sending.**

![Upload review with a fictional verified uploader](docs/images/upload-review.png)

**Expand transfer details, copy the log, and follow new entries automatically.**

![Transfer diagnostics with Copy logs and Auto-scroll](docs/images/transfer-details.png)

</details>

## Get started

1. Download the Windows x64 ZIP from [Releases](https://github.com/enginsoysal/devops-explorer/releases).
2. Verify its SHA-256 hash against the release's `SHA256SUMS.txt`.
3. Extract the **entire** ZIP. Run `DevOps Explorer.exe` for the desktop window, or `Open in browser.cmd` for the local browser interface.
4. Connect to your Azure DevOps organization, choose a local folder and destination, select items, and click **Review upload**.

See the [quick start](docs/QUICKSTART.md) for authentication and the complete upload workflow.

**The first release is unsigned.** Windows or your organization's policies may warn or block it. MIT licensing and checksums do not replace a publisher signature. Review the source, build it yourself, or have your IT team approve it; do not disable security controls.

## Two ways to use the same application

| Desktop | Local browser mode |
| --- | --- |
| Run `DevOps Explorer.exe`. | Run `Open in browser.cmd`. |
| Native application window. | Interface opens in your default browser. |
| Close the window to exit. | Click **Stop app** to shut down the local process before closing the tab. |

Browser mode is **local**, not a hosted website. It binds to `127.0.0.1` on a random port and requires a random session secret. Both modes use the same local backend and native folder chooser. Your files do not pass through a DevOps Explorer cloud service. The browser session secret is stored in that tab's session storage; Azure credentials are kept in the backend's memory.

## Supported destinations

### Azure Repos (Git)

- Browse projects, repositories, branches, and folders.
- Select local files or complete folders; nested structure is preserved.
- Review additions and replacements before sending.
- Upload as one atomic commit directly to the selected branch.
- Use the verified Azure DevOps credential owner as both commit author and committer, shown before uploading.
- Existing files require explicit replacement confirmation.
- Concurrent branch changes are rejected using the original commit ID.
- Empty repositories are initialized on their default branch.

**There are no application-defined upload size or file-count limits.** Larger or attribute-aware repository uploads automatically use our built-in streaming Git/LFS engine. Files from 50 MiB use Git LFS after explicit confirmation to update `.gitattributes`. No Git or Git LFS installation or bundled executable is required. Azure and repository policies still apply. See [large uploads](docs/LARGE-UPLOADS.md). Protected branches may require a pull request; pull request creation is not included in 0.4.1.

### Azure Artifacts (Universal Packages)

- Browse accessible feeds within a selected project and the latest 100 matching Universal Packages.
- Publish a selection as a new named, versioned Universal Package.
- Suitable for application packages, installers, binaries, and mixed folders.
- Uses the official Azure CLI and `azure-devops` extension, which must already be installed.
- Package versions are immutable: publish a new version instead of overwriting one.
- The selected items are copied to a temporary staging folder. Keep free space at least equal to the selection size, plus working space for Azure CLI.

The app does not execute uploaded scripts or installers. Azure CLI may download Microsoft's ArtifactTool on first use; this is part of the official Universal Packages workflow. No third-party tools are silently installed by DevOps Explorer.

## Authentication

- **Existing Azure CLI sign-in:** uses a cached sign-in for the organization’s detected tenant. Choose **Sign in / switch Microsoft account** to sign in with a different work account. Artifacts publishing uses the same validated credential as browsing.
- **Personal Access Token:** paste a PAT with the minimum required scopes. The app retains it only for the current session and clears its UI field after connecting.

Project discovery needs permission to view projects. Repos uploads need **Code: Read & write**; package publishing needs **Packaging: Read & write**, the relevant feed role, and organization/project access. See [authentication](docs/AUTHENTICATION.md). There is no embedded password login or persistent token vault in this release.

## Transfer details and updates

Expand **Verbose details** under a running or completed/stopped transfer to see timestamped steps and sanitized engine or Azure CLI diagnostics. Details are collapsed by default, retained only for this process session, and displayed in execution order. Closing a panel does not stop logging. **Copy logs** copies the complete currently retained sanitized log. **Auto-scroll** starts enabled and follows new entries; turn it off to read earlier lines. Logs can contain private paths, filenames, account names, and emails; review before sharing. Tokens are filtered, and HTTP credential tracing is not enabled.

Open **About → Check for updates** to check the latest stable GitHub release. The check is manual, sends no Azure credentials, and does not install or overwrite anything. Open the release page, verify its checksum, and extract the complete ZIP into a fresh folder after finishing transfers. The header, About dialog, runtime, and launcher derive their version from the package version; the obsolete sidebar number is removed.

## Build from source

Build requirements: Windows 10/11 x64, Node.js 24 LTS, npm, and Git. Git/Git LFS tools are not required to run repository uploads. Azure CLI is optional for PAT-based Git uploads and required for CLI sign-in or Artifacts.

```powershell
git clone https://github.com/enginsoysal/devops-explorer.git
cd devops-explorer
npm ci
npm test
npm run build
npm start
```

To run locally in your browser:

```powershell
npm run web
```

To generate the portable Windows release:

```powershell
npm run package
```

The ZIP is generated in `release/`. Dependencies are pinned in `package.json` and `package-lock.json`. `npm ci` downloads the Electron runtime from the official release distribution. Packaging tools are development dependencies; the shipped main process has no third-party Node dependencies.

The root contains `DevOps Explorer.exe` and `Open in browser.cmd`. Runtime files are grouped in `app/` and documentation in `docs/`. Extract 0.4.1 into a fresh folder instead of overlaying 0.1.0. The small root launcher uses the .NET Framework 4.x included with Windows 10/11; its source is in `launcher/Launcher.cs`.

The portable download includes Electron's Chromium/Node runtime, so it is substantially larger than the uploader's own code. It does not install additional services or bundled offers. The original icon can be regenerated with `npm run icon` using Node built-ins.

`npm run dev` starts the interface-only Vite preview. It does **not** enable transfers. Use `npm run build` followed by `npm start` or `npm run web` for the working application.

## Documentation

- [Quick start](docs/QUICKSTART.md)
- [Authentication](docs/AUTHENTICATION.md)
- [Architecture](docs/ARCHITECTURE.md)
- [Large installers and package uploads](docs/LARGE-UPLOADS.md)
- [Testing and release validation](docs/TESTING.md)
- [Release procedure](docs/RELEASING.md)
- [Security and trust](SECURITY.md)
- [Contributing](CONTRIBUTING.md)
- [Changelog](CHANGELOG.md)
- [Screenshots and sharing images](docs/SCREENSHOTS.md)

All documentation is maintained in English. Any behavior change must update the related Markdown documentation in the same contribution.

## Current boundaries

- Azure DevOps Services only; no on-premises Azure DevOps Server, TFVC, GitHub destination, or generic FTP/SFTP connection in 0.4.1.
- Uploads only: no downloads, remote delete, rename, editor, background sync, or cross-repository copying.
- One active transfer at a time; transfer results are session-only. No automatic retry or byte-level resume.
- Large or attribute-aware repository uploads use the built-in engine. Temporary disk space is needed for selected-file snapshots and the compressed pack; no Git/Git LFS tools are downloaded or executed.
- Local `.git` directories and symbolic links/junctions are excluded. Other hidden files are included; review your selection for credentials or private data. Empty directories are not uploaded.
- Network upload percentage is not available. The UI shows file-preparation progress and an indeterminate indicator while waiting for server confirmation.
- An interrupted request may already have reached Azure DevOps. Refresh the destination before retrying.
- Browser mode still requires the local application. A separately hosted browser-only edition is not included.

Copyright © 2026 Engin Soysal. [MIT License](LICENSE).

Lists use case-insensitive alphabetical ordering with natural numeric ordering (Item 2 before Item 10). Both file explorers keep folders first. Project ordering is applied after collecting all API pages.

Upload review paths, skipped-item lists, sign-in choices, and session transfer entries also use alphabetical ordering. Transfer entries sort by their visible name, then their detail; they are not ordered by time.
