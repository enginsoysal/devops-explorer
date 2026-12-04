# DevOps Explorer 0.3.0

## Verified upload identity

The active Azure DevOps credential owner's name/email are shown after connecting and in **Uploading as** before upload. Both REST and native Git commits use that identity as author and committer. The backend rechecks before sending and stops if identity changes. The default commit message is unchanged. Existing commits are not rewritten. Git metadata is not a tamper-proof audit record; Azure's authenticated pusher record remains separate.

## Expandable verbose details

**Transfers → Verbose details** starts collapsed. Expand it for timestamped preparation, Git/LFS, publishing, and result diagnostics. Completed/stopped transfers retain their log for this process session. Known tokens and authorization details are filtered; paths, filenames, and account information may still be sensitive. Review before sharing. No file contents or HTTP credential traces are logged. Network upload percentage is not available.

## Correct versions and manual updates

The obsolete sidebar version is removed. Header, About, runtime, and native launcher derive their version from the same package version. **About → Check for updates** checks GitHub only on request, without Azure credentials. Open a release and update manually; no automatic download, installation, or modification of active transfers.

## Portable layout and existing behavior

Extract the complete ZIP into a fresh folder. Only `DevOps Explorer.exe` and `Open in browser.cmd` are root files; runtime and English documentation remain in subfolders. No application-defined upload size/count limits. Alphabetical browsing lists, explicit replacement/LFS confirmation, tenant-aware Microsoft sign-in, and MFA remain supported.

Windows binaries remain unsigned. SHA-256 checksums verify integrity, not publisher identity. Source is MIT licensed.
