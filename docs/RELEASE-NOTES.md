# DevOps Explorer 0.1.0

The first release of an MIT-licensed two-pane uploader for Azure DevOps.

## Included

- Portable Windows x64 application; extract the entire ZIP and run `DevOps Explorer.exe`.
- Local browser mode via `Open in browser.cmd`; click **Stop app** to exit the backend.
- Local folders on the left, Azure DevOps destinations on the right.
- Reviewed Git uploads with replacement confirmation and branch concurrency protection.
- Universal Package publishing through the official Azure CLI extension.
- Session-only credentials and results, with no telemetry or installed background service.
- English source/build/security documentation in the repository.

## Requirements and boundaries

Windows 10/11 x64. PAT-based Git transfers do not require Git or Azure CLI. Existing CLI sign-in and Artifacts publishing require Azure CLI; publishing also requires its `azure-devops` extension. Install prerequisites separately. Azure CLI may download Microsoft's ArtifactTool for package transfers.

Git uploads are limited to 1,000 files, 20 MiB per file, and 40 MiB total. Universal Packages require a new version and temporary disk space. No editor, downloads, remote delete/rename, GitHub destination, hosted website, automatic retry, or byte-level resume in this release.

**This release is unsigned.** SHA-256 checksums verify integrity against the published assets; they are not a publisher signature. Follow your IT policy. Do not disable protective controls to run the application.

See the README and `docs/QUICKSTART.md` for usage, authentication, and cancellation behavior.
