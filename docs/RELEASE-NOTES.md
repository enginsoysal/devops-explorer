# DevOps Explorer 0.4.2

Fixes the ordinary repository-pack path separately from the LFS fix in 0.4.1. Large smart-HTTP pack requests now use chunked framing, following Git's small-request buffering convention. Small requests retain Content-Length. The 1 MiB threshold selects framing and is not an upload-size limit.

Verbose details and errors now identify repository pack size, object count, HTTP framing, and available allowlisted service correlation IDs. Authentication headers and response bodies are not logged.

A selection containing thousands of small files can create a large ordinary pack even when LFS succeeds. Chunked framing improves compatibility but cannot override an actual Azure/proxy policy. A 413 alone does not establish a file-count cap or prove which system rejected the request.

Selections remain one atomic commit. No forced LFS migration, automatic retry, extra Git/Git LFS install, or application-defined upload size/count limit is introduced.

Extract the complete ZIP into a fresh folder. Windows builds remain unsigned; checksums verify integrity rather than publisher identity. Source remains MIT licensed.
