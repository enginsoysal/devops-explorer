# DevOps Explorer 0.2.1

## Large application installers and packages

No application-defined maximum file size, total upload size, or selected-file count. Large/attribute-aware repository selections automatically use installed Git for Windows with Git LFS. Files from 50 MiB are proposed for LFS, with explicit review confirmation before updating root `.gitattributes`. This is a routing threshold, not a size cap. Azure and repository policies remain enforced. Read docs/LARGE-UPLOADS.md for dependencies, temporary space, and how other clients retrieve LFS files.

## Alphabetical lists

Projects, repositories, branches, feeds, packages, review paths, skipped items, sign-in methods, and transfer entries sort alphabetically, ignoring letter case and using natural numeric order. Both explorers keep folders first. Project sorting covers all retrieved API pages.

## Portable layout

Extract into a new folder. `DevOps Explorer.exe` and `Open in browser.cmd` are in the root. Runtime files are in `app/`; English guides and licenses are in `docs/`.

Microsoft tenant selection and MFA remain handled by official Microsoft sign-in. This Windows build remains unsigned. Checksums verify integrity, not publisher identity.

The final validation also pins installed Git/Git LFS tools and filters to absolute paths. Uploaded executable filenames cannot shadow those tools. Version 0.2.0 was withdrawn before delivery; use this 0.2.1 release.
