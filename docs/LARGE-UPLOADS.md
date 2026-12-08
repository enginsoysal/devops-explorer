# Large installers, packages, and folders

DevOps Explorer 0.4.2 has **no application-defined maximum file size, selection size, or file count**. Azure permissions, repository/transfer policies, network availability, filesystem limits, and available local resources still apply.

## Built-in upload engine

Small attribute-free selections can use the existing Azure REST uploader. Larger selections or repositories with attributes use our own streaming Git/LFS protocol implementation, written with Node built-ins. Neither route requires installed or bundled Git/Git LFS executables. The app does not clone, fetch a partial repository, run git add, execute uploaded software, or use global Git configuration. This removes the partial-clone/indexing step that could fail with fetch-pack / TF401035 missing-object errors. A genuinely missing server-side tree/attribute object can still require repository repair; the app cannot invent it.

Only metadata for affected trees and relevant attribute files is read. Unselected files, directories, executable modes, symbolic-link entries, and submodules remain referenced by their existing object IDs. Selected files become checked temporary snapshots. The engine creates blob/tree/commit objects and a compressed pack incrementally on disk, sends it through authenticated Git smart HTTP, and requires both a successful server status and the expected branch head. The commit is a descendant of the reviewed head; the protocol's expected old object ID rejects concurrent changes. There is no automatic retry after uncertain results.

## Git LFS protocol

Files from **50 MiB** are proposed for LFS after explicit confirmation to update root `.gitattributes`. This is a storage suggestion/routing threshold, not a maximum. Choose **Repository rules only** to avoid adding rules; Azure decides whether an ordinary upload is accepted. Existing LFS rules still apply. The engine implements the standard LFS basic batch/upload/verification protocol itself; it does not run git-lfs. Other Git clients still need LFS support to retrieve LFS-tracked binaries.

LFS payloads are streamed before the commit. SHA-256 validates snapshots and streamed LFS contents; Git objects and the pack have their standard SHA-1 integrity checks. An interrupted or rejected branch update can leave unreferenced LFS objects in Azure. Refresh before retrying.

Root and nested attribute patterns, quoted filenames, glob patterns, and explicit filter unset/reset rules determine LFS selection. Nested overrides of proposed root LFS tracking stop the operation before a commit. Existing matching LFS rules are reused without repeatedly appending duplicate rules. Custom attribute macros and non-LFS clean filters are rejected with an actionable error; external filter programs are never executed. The engine preserves uploaded bytes and does not apply text/EOL/encoding conversions. Upload actual file contents, not unhydrated LFS pointer files. Custom endpoints from `.lfsconfig` are not used; LFS goes to the selected Azure repository.

## Temporary space, cancellation, and errors

Keep free temporary-drive space for selected snapshots plus a compressed repository pack. Large LFS payloads are represented by small pointers in that pack. There is no app-defined space quota; actual disk-full/filesystem errors are reported. Snapshotting a single file may finish before cancellation takes effect. Hashing, compression, and network transfers honor cancellation. Cleanup removes only the owned temporary directory while the process remains running. Crashes can leave `devops-explorer-engine-*` directories containing private selected files. Review before deleting them.

The authenticated uploader's name/email are used as both author and committer. They are shown before upload. Azure's authenticated pusher is separately recorded. Branch protection and storage policies remain enforced; author metadata is not a tamper-proof audit record.

**Verbose details** shows preparation, hashing, pack construction, LFS bytes sent, server progress, and confirmation. It starts collapsed. **Copy logs** copies all currently retained sanitized entries; **Auto-scroll** starts enabled and can be disabled for reading. Logs and selected paths can be sensitive. Network bytes sent do not themselves mean the server accepted the commit.

The review's first 100 alphabetically sorted paths are a display preview, not a file-count limit.

Protocol references: [Git pack format](https://git-scm.com/docs/gitformat-pack), [Git smart HTTP](https://git-scm.com/docs/gitprotocol-http), [LFS batch](https://github.com/git-lfs/git-lfs/blob/main/docs/api/batch.md), [LFS basic transfer](https://github.com/git-lfs/git-lfs/blob/main/docs/api/basic-transfers.md), [Azure Git limits](https://learn.microsoft.com/en-us/azure/devops/repos/git/limits).

## HTTP 413 and upload diagnostics (0.4.1)

The LFS uploader honors a server action requesting chunked HTTP transfer. Version 0.4.0 incorrectly replaced that request with Content-Length; 0.4.1 corrects the framing without adding any upload-size restriction. Unknown transfer encodings are rejected, and supplied framing headers are not blindly forwarded. Logs identify the LFS object, declared size, selected framing, and which request received HTTP 413. A 413 means the server or an intermediary rejected request size; it does not identify a specific service policy or prove a DevOps Explorer limit. Local bytes streamed are not server acceptance.

Opening/closing About changes only renderer UI state. A regression test keeps an upload pending while About is opened/closed and then confirms it succeeds. About does not cancel uploads or check for updates automatically. Server/proxy policies can still reject correctly framed requests; no automatic retry is made.

## Repository packs and many small files (0.4.2)

The repository pack is a different request from an LFS object PUT. A selection of many individually small files may still create a large ordinary Git pack, even when LFS works correctly. A 780 MiB selection compressing to a roughly 393 MB pack is not evidence that 2,880 files exceeds a file-count limit.

Versions through 0.4.1 always set Content-Length for the smart-HTTP receive-pack POST. Version 0.4.2 uses chunked framing above 1 MiB, matching Git's small-request buffering convention; smaller requests retain Content-Length. This is an HTTP framing choice, not a maximum upload size. It does not split a selection into multiple commits, force files into LFS, retry automatically, or bypass a server/proxy policy. Both flows still need a successful server result and final branch-head verification.

Verbose details identifies pack size, object count and framing. Rejections identify the repository-pack request and include available allowlisted service correlation identifiers. No response body or authentication header is logged. A correctly framed request may still be rejected by an actual service/intermediary size policy; the UI alone cannot establish which system imposed it.

Reference: [Git http.postBuffer and chunked requests](https://git-scm.com/docs/git-config.html#Documentation/git-config.txt-httppostBuffer).
