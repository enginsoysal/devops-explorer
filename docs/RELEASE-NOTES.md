# DevOps Explorer 0.4.0

## Troubleshooting logs

**Copy logs** copies the complete currently retained sanitized transfer log, including entries outside the visible area. **Auto-scroll** starts enabled and follows new lines; disable it to read earlier entries and enable it to return to the bottom. Verbose details remains collapsed by default. Logs may contain private paths/account information; review before sharing. Copying is explicit and the OS controls clipboard lifetime.

## Our own Git/LFS upload engine

Repository uploads no longer require installed or bundled Git/Git LFS executables. An original publisher built with Node standard libraries handles streamed Git objects/packs, authenticated smart HTTP, LFS basic batch/upload/verification, and exact branch concurrency. The partial-clone/fetch/index step behind the earlier fetch-pack/TF401035 failure is removed. Existing unselected tree entries/modes are preserved without downloading their file contents.

No app-defined upload size/count limits. Verified author/committer, alphabetical browsing, explicit overwrite/LFS consent, session-only credentials, MFA-aware Microsoft sign-in, and clean portable root remain. Azure policies still decide acceptance. No automatic retry follows an uncertain result.

The engine preserves uploaded bytes. Supported attribute patterns choose LFS; custom macros and non-LFS clean filters fail clearly before committing. Custom LFS endpoints and text/EOL/encoding conversion are not applied. See docs/LARGE-UPLOADS.md. Official Azure CLI remains required for Microsoft CLI sign-in and Universal Packages; PAT repository uploads do not need it.

Extract the full ZIP into a fresh folder. Only DevOps Explorer.exe and Open in browser.cmd are root files. Windows builds remain unsigned; checksums verify integrity rather than publisher identity. Source is MIT licensed.
