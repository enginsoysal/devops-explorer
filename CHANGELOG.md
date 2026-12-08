# Changelog

All notable changes are documented here in English. Versions follow Semantic Versioning.

## Unreleased

- Refresh public screenshots with fictional demo data, add upload-review/diagnostic views, and provide a dedicated GitHub social-preview image.
- Add a reproducible screenshot capture command and document image privacy and sharing setup.

## 0.4.2 — 2026-12-08

- Use chunked smart-HTTP framing for repository-pack requests above 1 MiB; retain fixed length for small requests without imposing an upload cap.
- Identify pack size, object count and framing in transfer logs and HTTP rejection errors.
- Include available allowlisted Azure/service correlation IDs while discarding error bodies without logging them.
- Add real wire-framing/413 regression coverage and an opt-in 2,880-file/780 MiB sandbox test.
- Preserve one atomic commit, exact branch concurrency, existing LFS choices and no automatic retries.
- Update ASAR packaging and omit unused installer peers, retaining the existing strict dependency audit.

## 0.4.1 — 2026-12-04

- Honor server-requested chunked framing for LFS PUT uploads instead of replacing it with Content-Length.
- Log selected LFS framing and identify the failed object upload in HTTP 413 diagnostics, without exposing credentials or adding a size cap.
- Test real HTTP wire framing for both chunked and fixed-length bodies and confirm rejected requests are not retried automatically.
- Verify opening/closing About during an active upload does not interrupt it.

## 0.4.0 — 2026-12-04

- Add Copy logs for the complete currently retained sanitized transfer log in desktop and local browser modes.
- Enable automatic scrolling to new verbose entries by default, with an Auto-scroll toggle for reading older lines.
- Replace installed Git/Git LFS processes with an original built-in Git pack/smart-HTTP and LFS basic-transfer publisher using Node built-ins.
- Remove partial-clone/fetch/index steps, external clean programs, and Git/Git LFS runtime installation requirements.
- Preserve untouched tree entries/modes, raw file bytes, verified author/committer, exact reviewed-head concurrency and server confirmation.
- Stream snapshots, compressed pack objects and LFS payloads, validate hashes, and retain no app-defined upload size/count quotas.
- Document supported attributes and explicit rejection of custom macros/non-LFS clean filters instead of executing them.

## 0.3.0 — 2026-12-04

- Use the authenticated Azure DevOps credential owner's verified name/email as both author and committer for REST and native Git uploads.
- Show the upload identity after connection and before upload; recheck it before submission and reject identity changes.
- Add collapsed-by-default verbose details for active, completed, and stopped transfers, retaining sanitized timestamped tool output in session memory.
- Filter credentials across process chunks without logging file contents or enabling HTTP credential tracing.
- Add a manual GitHub stable-release check in About; open trusted release links without automatic installation.
- Derive UI/runtime/launcher versions from the package version and remove the stale sidebar version.
- Retain the clean portable root, alphabetical browsing lists, and absence of app upload-size/count quotas.

## 0.2.1 — 2026-12-04

- Pin Git and Git LFS executables and filters to installed absolute paths, so uploaded files named `git.exe` or `git-lfs.exe` cannot be executed as tools.
- Exclude working-directory executable lookup from native child processes and redact raw/Basic-encoded credentials in tool errors.
- Withdraw 0.2.0 during final release validation; use 0.2.1.

## 0.2.0 — 2026-12-04 (withdrawn before delivery)

- Remove all application-defined upload file-size, total-size, and selected-file-count caps.
- Automatically use isolated native Git for large or attribute-aware uploads, with explicit Git LFS confirmation for files from 50 MiB.
- Preserve unselected repository files, disable repository hooks, and enforce the reviewed branch head.
- Restore `Open in browser.cmd` to the root beside the executable.
- Select matching cached tenant profiles without changing the user’s default CLI account.
- Invoke the official Azure CLI Python runtime directly on Windows instead of passing arguments through its batch wrapper.
- Upload review paths, skipped-item lists, sign-in choices, and session transfer entries also use alphabetical ordering. Transfer entries sort by their visible name, then their detail; they are not ordered by time.

- Sort projects, repositories, branches, feeds, and package lists alphabetically, ignoring letter case and ordering numbers naturally (Item 2 before Item 10).
- Sort projects after collecting all API pages, so later pages are not left out of order.
- Apply the same name ordering to both file explorers, keeping folders before files.

## 0.1.1 — 2026-12-04

- Detect the selected organization's Microsoft Entra tenant instead of always using the default Azure CLI tenant.
- Add explicit Microsoft account switching and an optional tenant override, including accounts without Azure subscriptions.
- Explain account/organization access failures and use the same validated credential for package publishing.
- Clean the portable root: only `DevOps Explorer.exe`, with runtime files in `app/`, documentation in `docs/`, and the browser launcher in `tools/`.
- Add an original, source-available C# launcher using the .NET Framework included with supported Windows versions; no runtime download or elevation.

## 0.1.0 — 2026-12-04

Initial release:

- Portable Windows x64 desktop application and local browser mode using the same backend.
- Two-pane local and Azure DevOps browsing.
- PAT authentication and existing Azure CLI sign-in.
- Recursive file/folder uploads to Azure Repos as one reviewed commit.
- Explicit replacement confirmation and optimistic branch concurrency checks.
- Universal Package publishing through official Azure CLI tooling.
- Session-only transfer results, preparation progress, and best-effort cancellation.
- MIT-licensed source, English documentation, automated checks, and release checksums.

Known boundaries: unsigned Windows builds; local browser mode requires the application; no editor, download, remote delete/rename, GitHub destination, persistent settings, byte-level resume, or automatic retry. See `README.md` for precise limits.
