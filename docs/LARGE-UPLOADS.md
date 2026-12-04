# Large installers, packages, and folders

DevOps Explorer 0.2.1 has **no application-defined maximum file size, selection size, or file count**. Azure DevOps permissions, storage/transfer policies, network availability, and available local resources still apply. The previous 20 MiB / 40 MiB / 1,000-file rejection is removed.

## Automatic upload routing

Small, attribute-free repository selections can use the REST uploader. A larger selection, or a repository containing `.gitattributes`, uses the installed Git client. The old size/count values are only routing thresholds now; they do not reject uploads.

The Git route requires **Git for Windows with Git LFS**, installed separately and available to the app. No Git distribution is silently installed or bundled. Universal Packages remain available as another destination, not a mandatory workaround for an app limit.

## Git LFS

Files from **50 MiB** are automatically proposed for Git LFS. This is a storage-routing threshold, not a maximum. Before uploading, review the explicit confirmation to track these files and update the repository's root `.gitattributes`. Other clients need Git LFS to retrieve the actual contents rather than pointer files.

You can instead choose **Repository rules only** in the review. This does not add LFS rules or impose a replacement size limit: existing repository attributes apply, and Azure decides whether the resulting ordinary Git/LFS push is accepted. LFS is recommended for large binaries, not a mandatory size gate imposed by DevOps Explorer.

The upload makes one commit containing selected files and, when needed, the LFS tracking configuration. Existing repository attributes are restored and used. If a nested attribute overrides LFS for a large file, the app stops before pushing rather than silently putting the large binary into the Git object database. Resolve the conflicting attributes or choose another destination.

Git LFS objects are transferred before the branch commit. If the branch changes, a policy rejects the commit, or the transfer is interrupted, unreferenced LFS objects can already have reached Azure. Refresh before retrying. No automatic retry occurs.

## Azure limits remain Azure's responsibility

Azure documents a 5 GB ordinary Git push limit and different treatment for LFS objects. Repositories can also enforce their own file-size and branch policies. DevOps Explorer does not bypass those policies or impose a replacement upload-size maximum. A server rejection is reported with the Git/Azure error, with credentials redacted.

References: [Azure Git limits](https://learn.microsoft.com/en-us/azure/devops/repos/git/limits), [large files and LFS](https://learn.microsoft.com/en-us/azure/devops/repos/git/manage-large-files), and [Azure partial clone support](https://devblogs.microsoft.com/devops/git-partial-clone-now-supported-in-azure-devops/).

## Temporary space and integrity

The Git route uses an isolated temporary repository. It fetches the branch tree with blobless shallow fetch and checks out attribute files only, preserving unselected files in the Git index. Azure may transfer additional objects needed to evaluate attributes.

Selected files are copied to staging, and Git/LFS creates its object caches there. Leave enough free space for the selection, Git/LFS caches, and fetched metadata. There is no app-defined space quota; an actual disk-full or filesystem error is reported if resources run out. Source files are checked before and after copying. Uploaded software is never executed.

Repository hooks and inherited external filters are not executed. The controlled LFS filter and built-in Git attribute handling are used. Text attributes may normalize line endings as they would in Git. Commits from this route use the `DevOps Explorer` author identity; Azure still records the authenticated pusher. Global Git configuration is not changed.

The temporary repository is removed after completion, cancellation, or error when the process remains running. A crash/forced exit can leave selected files, Git/LFS objects, and tool diagnostics in the system temporary directory. Review leftover `devops-explorer-git-*` directories before removing them.

The review shows the first 100 alphabetically sorted source paths for readability and the complete total count. This display preview does not limit the number of files uploaded.
