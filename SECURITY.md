# Security and trust

DevOps Explorer is MIT-licensed source code, not a guarantee of safety. Inspect the source and build pipeline before approving it for your environment.

## Release status

Version 0.4.2 Windows binaries are **unsigned**. A SHA-256 checksum detects changes relative to the published checksum; it does not authenticate the publisher. Releases are built from the tagged source using GitHub Actions. Verify the release workflow and commit, not only a file name. Code signing and independent security review are not included in this release.

## What the app does

- Reads only the local folder selected through its native chooser and descendants.
- Connects to the Azure DevOps organization you specify using official HTTPS endpoints.
- Writes to the selected repository branch or package feed only after upload review.
- Keeps Azure credentials in backend memory during the session.
- Uses official Azure CLI tooling for Universal Packages when that feature is selected.
- Runs a session-authenticated, loopback-only server if browser mode is explicitly selected.

## What it does not do

- No telemetry, advertising, startup registration, automatic update installation, elevated installation, or installed background service.
- No execution of uploaded software, scripts, installers, or macros.
- No token persistence implemented by the app.
- No bypass of branch policies, feed permissions, antivirus, or enterprise application controls.

## Important limits

- Other hidden files are included unless they are `.git` metadata or links. Check selections for secrets before uploading.
- Temporary package copies may remain after a forced exit/crash. They can contain the selected private files.
- An interrupted upload may already have been accepted by Azure DevOps. Refresh before retrying.
- Azure CLI can use credentials configured outside the app and can download Microsoft's ArtifactTool. Review its configuration and your organization's approval requirements.
- Unsigned binaries may be blocked by Windows or corporate policy. Do not disable protective controls to run them.
- This first release has no independent penetration test or supply-chain attestation claim.

## Reporting a vulnerability

Use the repository's private vulnerability reporting feature if available, or contact the maintainer through their GitHub profile. Do not publish credentials or exploit details in a public issue. For ordinary bugs, open a GitHub issue with redacted reproduction steps.

## Dependencies

The main process uses Node.js built-ins and Electron. The UI bundles React (MIT) and Lucide icons (ISC). These dependencies retain their own open-source licenses; DevOps Explorer's code is MIT. Build tools are development dependencies. See `package-lock.json`, `THIRD_PARTY_NOTICES.md`, and the Electron/Chromium license files shipped in the portable distribution. Run `npm audit` before each release; an empty report is not a comprehensive security review.

## 0.1.1 authentication and launcher

Tenant discovery is unauthenticated and validates the returned tenant identifier. Explicit Microsoft sign-in uses Azure CLI and therefore updates its normal persistent sign-in cache; the app itself still does not persist tokens. Publishing uses the same session token as browsing.

The portable root executable is a small C# launcher. It only starts the fixed relative `app/DevOps Explorer.exe` path and optionally forwards the fixed `--web` switch. Keep the complete distribution together in a trusted folder; replacing its runtime executable can change what the launcher runs. Both launcher and runtime remain unsigned.

## Built-in repository transport (0.4.0)

Large and attribute-aware uploads use our own Git pack/smart-HTTP and LFS basic-transfer implementation with Node built-ins. No Git/Git LFS executable, hook, repository configuration program, or uploaded software is executed. The earlier external Git/partial-clone implementation is removed. Ordinary uploaded bytes are preserved; unsupported custom clean filters/macros fail before committing. Temporary snapshots and packs may contain private files and remain after forced exit.

HTTPS, fixed Azure service URLs, disabled redirects, validated LFS action hosts, expected old branch ID, server status, and final head checks protect the transfer boundary. Azure credentials are not forwarded to object-storage hosts. File/object/pack integrity is checked; this is not a signed commit or independent security audit. No app-defined upload size/count quota is introduced.

## Identity, diagnostics, and manual updates (0.3.0)

Git authors and committers use the Azure DevOps authenticated credential owner's name/email, verified by the backend at connection, preparation, and upload. Renderer-supplied identity overrides are not accepted. Git metadata is user-changeable and unsigned; the server's authenticated pusher record is distinct. Shared credentials are unsuitable for identifying separate human operators.

Verbose transfer logs live in backend memory for this process session and are available through the existing authenticated local API/IPC boundary. Known raw and Basic-encoded tokens, authorization headers, token JSON fields, URL query strings (including signed URLs), and terminal control codes are filtered. Tool output is framed into complete UTF-8 lines before filtering, including secrets split across process chunks. File contents and HTTP credential traces are not logged. Paths, filenames, account names, emails, and server diagnostics can still be sensitive: review before sharing. No app diagnostic log file is persisted; normal CLI temporary cache behavior still applies.

**Check for updates** explicitly contacts the fixed public GitHub latest-release API with the app version and no Azure credentials. There is no startup/background check or automatic download/install. The backend constructs trusted GitHub release links rather than accepting arbitrary URLs from the renderer or release response. GitHub may see ordinary request metadata such as your network address. Updates do not modify an active transfer.

## Log copying and scrolling (0.4.0)

Copy logs formats only the already sanitized backend log for the requested session transfer and writes it to the OS clipboard on explicit click. It includes all currently retained entries, not only visible lines. The clipboard can retain private paths/account details after the app closes, and other local software may read it; review before sharing. Auto-scroll changes only the visible position, never logging or redaction.

## Build dependency maintenance (0.4.2)

Packaging uses patched @electron/asar 4.3.4 and its locked glob dependency. The unused Squirrel installer peer dependency chain is excluded through the committed npm peer-resolution configuration. This portable/ZIP application does not ship that installer. Audit checks still run without reducing their severity threshold. These are build dependencies; repository transfers continue to use Node built-ins.
