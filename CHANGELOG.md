# Changelog

All notable changes are documented here in English. Versions follow Semantic Versioning.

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
