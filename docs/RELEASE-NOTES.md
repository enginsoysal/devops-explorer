# DevOps Explorer 0.4.1

Fixes an LFS framing error in 0.4.0: when Azure requests chunked transfer, the built-in uploader now honors that request instead of forcing Content-Length. The HTTP client generates the wire framing; no installed Git/Git LFS tool is used. No application-defined upload size/count limit is added.

Verbose logs identify the LFS object, size, HTTP framing, and upload request receiving HTTP 413. A server/intermediary can still reject request size; streamed bytes do not mean the upload was accepted. No automatic retry follows an uncertain result.

Opening/closing About during an active upload is covered by a regression test and does not interrupt the transfer or start an update check automatically. Existing copyable/default-collapsed verbose logs, Auto-scroll, identity auditing, MIT source and clean portable root remain.

Extract the complete ZIP into a fresh folder. Windows binaries remain unsigned; checksums verify integrity rather than publisher identity.
