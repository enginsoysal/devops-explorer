# Architecture

## Application boundary

The React/TypeScript interface in `src/` uses the allowlisted Electron preload bridge or the same session-authenticated loopback API in local browser mode. The sandboxed renderer has no Node integration. The main process validates sender/frame, blocks navigation/new windows, and denies browser permission requests. The browser server validates Host, Origin, content type, session secret, and static paths. It is local-only, not a hosted service.

The native folder chooser authorizes a resolved root. Traversal, symlinks/junctions, and local Git metadata are excluded. Selected files are checked before/after copying. The boundary is practical desktop isolation, not protection against a malicious local administrator. The backend retains credentials, identity, plans and diagnostics in session memory; no app credential/profile/history file is persisted. Ordinary runtime caches and Azure CLI's separate sign-in cache still exist.

## Repository uploads

`core.cjs` handles scanning, Azure REST, alphabetical browsing, and small attribute-free Base64 Pushes requests. Existing thresholds choose a transport rather than rejecting selections. No app size/count quota exists.

`upload-engine.cjs` is the large/attribute-aware publisher. It reads the reviewed commit and only affected tree metadata through Azure REST, preserves untouched object IDs and modes, snapshots selected files, and builds changed trees and a descendant commit. It never clones/fetches, launches Git/Git LFS, runs hooks/clean programs, or executes selected binaries.

`git-pack.cjs` implements canonical SHA-1 object IDs, UTF-8/mode-aware tree ordering, pack-v2 headers, streamed zlib object compression, trailer verification, and packet-line framing. Full file payloads are streamed from disk; only metadata, pointers, and tree/commit bodies are buffered. Pack generation checks that each snapshot still matches its expected object ID.

`git-attributes.cjs` evaluates supported root/nested patterns for LFS selection, including quotes, globstar, bracket patterns and explicit filter resets. Bytes are otherwise preserved. Custom macros and external clean filters fail clearly before committing rather than executing programs or guessing their effects. See LARGE-UPLOADS.md for supported scope.

LFS uses an authenticated basic batch request, SHA-256-addressed streaming PUT, and optional verify action. Action URLs must be HTTPS, in the selected Azure organization or approved Microsoft object-storage hosts. Session credentials are never forwarded to another host; only server-provided action headers can authorize storage. Redirects are disabled. Azure's decorative organization username is stripped from action URLs, and HTTP framing follows the validated server action: chunked when requested, otherwise a locally computed Content-Length. The HTTP client generates framing headers; arbitrary action framing headers are not forwarded.

Git smart HTTP discovery negotiates report-status and optional side-band progress. A POST carries the exact reviewed old branch ID, new commit ID, and streamed pack. Requests above 1 MiB use chunked framing; smaller requests use a computed Content-Length. The threshold is transport framing rather than a selection quota. Error diagnostics retain only allowlisted correlation headers, never response bodies or authentication headers. The server must report successful unpack and ref update, and the final branch head must match. Concurrent updates are rejected. LFS objects may already exist if the later branch update fails. Uncertain results are not retried automatically.

## Identity

`identity.cjs` maps connectionData's authenticatedUser using the active credential. Connection, preparation and submission recheck identity. Immutable backend upload plans provide author and committer for REST and built-in commits; renderer identity overrides are ignored. Git metadata is distinct from Azure's authenticated pusher. Azure API version is 7.1 except unversioned connectionData discovery.

## Diagnostics and clipboard

`diagnostics.cjs` retains sanitized, timestamped per-transfer entries with incremental cursors. No file payloads or HTTP credential traces are logged. The default-collapsed details panel polls only while open. Auto-scroll defaults on and can be disabled. Copy logs invokes the backend's `transfer-copy` handler, which formats the complete currently retained sanitized transfer log and writes it through Electron's clipboard API. It does not accept arbitrary clipboard text or unredacted input from the renderer. The same operation serves local browser mode without granting browser clipboard permissions. Clipboard lifetime is controlled by the OS.

## Microsoft tooling and packaging

`auth.cjs` uses official Azure CLI for cached/interactive tenant-aware Microsoft sign-in and MFA. Universal Packages still use the CLI/azure-devops extension and Microsoft's ArtifactTool, with the same validated credential in a child environment. The constant PowerShell bridge invokes Azure CLI's Python runtime with argument arrays; no user-controlled shell text is interpolated. PAT repository uploads need none of those external tools.

`updates.cjs` implements an explicit public GitHub stable-release check with fixed trusted URLs. No background check or automatic install exists. Package version supplies UI/runtime/generated C# launcher metadata. The small launcher starts a fixed runtime path. Only the executable and browser shortcut are root files; runtime and English documentation remain grouped in subfolders.
