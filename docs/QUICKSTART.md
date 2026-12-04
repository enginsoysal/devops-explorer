# Quick start — DevOps Explorer 0.4.0

## Launch

Extract the complete Windows ZIP into a new folder you can write to. Keep the `app/` and `docs/` subfolders beside the root executable. Do not overlay the new layout onto the old 0.1.0 folder, because that would leave the old loose runtime files in place.

- **Desktop:** open `DevOps Explorer.exe`.
- **Browser:** open `Open in browser.cmd`. This launches the local backend and opens your default browser. Click **Stop app** when finished; closing the tab alone does not stop the backend.

The release is unsigned. Follow your organization's software approval policy. No administrator access is requested by the application.

## Connect

Enter your organization name or URL, such as `https://dev.azure.com/your-organization/`.

Choose an authentication method:

1. **Existing Azure CLI sign-in:** install Azure CLI separately and run `az login` in your own terminal. Select the appropriate tenant/account if necessary. Then click **Connect** in the app.
2. **Personal Access Token:** enter a PAT you created in Azure DevOps. Use minimum permissions and a short expiry. The app does not save it to disk.

For a different company or tenant, select **Sign in / switch Microsoft account** and complete Microsoft sign-in with that work account. The tenant is detected automatically; use **Tenant (optional)** only to override it. This updates Azure CLI’s normal sign-in cache.

Only projects your identity can access will be listed. Account/tenant mismatch and organization restrictions can prevent connection even when your browser is already signed in.

## Upload files to Git

1. Click **Choose folder** on the left and choose your applications folder.
2. Click folder names to browse; use checkboxes to select files or folders for upload. Checking a folder includes its descendants. Selection is cleared when you navigate to another local folder.
3. On the right, select **Repositories**, a project, a repository, and a branch. Click remote folders to select the upload location.
4. Enter an upload description, which becomes the commit message.
5. Click **Review upload**. Verify **Uploading as** (name and email), the destination, file count, total size, and replacements. The dialog displays the first 100 file paths and the total count.
6. If replacing files, tick the explicit replacement confirmation.
7. Click **Upload files**. Wait for the confirmed result and commit ID in Transfers.

The selected item names are preserved. Selecting a folder called `ExampleApp` uploads `ExampleApp/...` below the current remote folder. Selecting files inside that folder uploads those files directly below the current remote folder.

There are no application-defined upload size or file-count limits. Large/attribute-aware selections use the built-in engine, without installed Git/Git LFS tools. Files from 50 MiB are proposed for LFS and require explicit tracking/configuration confirmation. Empty folders and `.git` metadata are not uploaded. Branch policies remain in force.

## Publish a software package

Install the prerequisites separately:

```powershell
az extension add --name azure-devops
az login
```

Then:

1. Choose local files/folders using the same left-hand pane.
2. Select **Artifacts packages**, a project, and an existing feed. Feed creation is managed in Azure DevOps, not in this version of the app.
3. Enter a lowercase package name such as `example-app` and a new version such as `1.0.0`.
4. Review and upload. The complete selection is published as one Universal Package, preserving selected top-level names.

Existing package versions cannot be overwritten or reused. Increase the version for another upload. A temporary copy of your selection is made on the system temporary drive and removed after completion, cancellation, or error when the process remains running. After a crash, manually inspect leftover `devops-explorer-*` folders in your Windows temporary directory before removing them.

## Cancellation and retry

Click **Cancel** while preparing or uploading. Cancellation is best effort; copying one large file can finish before cancellation takes effect. If a request has already been accepted by Azure DevOps, it may succeed even if the client loses its connection. Refresh the destination, verify the result, then review a new upload if necessary. The app does not retry automatically.

## Troubleshooting

| Message or symptom | Action |
| --- | --- |
| Azure CLI is missing | Install Azure CLI separately and restart the app, or use a PAT for Repos. |
| azure-devops extension missing | Run `az extension add --name azure-devops` yourself. |
| Access denied | Check PAT scopes, project membership, repository permissions, and feed publisher role. |
| CLI sign-in fails | Run `az login` for the correct tenant. A browser login or `az devops login` PAT alone does not provide an Entra token. |
| Branch changed | Refresh, review the new destination state, then prepare again. |
| Protected branch rejects upload | Choose an allowed branch. Creating a PR is outside 0.4.0. |
| Package version exists | Use a new version; versions are immutable. |
| Git/Azure rejects the upload | Read the server error and check repository policy; see LARGE-UPLOADS.md. |
| Browser connection fails | Restart browser mode from the launcher. Each launch has a new local URL and session. |
| App blocked by policy | Ask your IT team to review the source/build; do not bypass their controls. |

For large software folders, see `LARGE-UPLOADS.md`. The previous REST-upload caps now only choose the transport; they no longer reject the selection.

## Verbose transfer details

Under **Transfers**, click **Verbose details** to expand the running transfer's timestamped steps and tool output. It starts collapsed. You can collapse it again without stopping collection. Completed and stopped transfers keep their details for the current process session. **Copy logs** copies the complete currently retained sanitized log, including lines above or below the visible area. **Auto-scroll** is enabled by default and follows new entries at the bottom. Turn it off to read earlier output without jumping; turning it on jumps back to the latest entry. Clipboard contents are managed by Windows and remain until replaced. Details may include private file paths and account information; review before sharing. Restarting the app clears this session history. Network percentage remains unavailable; staging reaching 100% does not mean indexing, LFS, or the remote push has finished.

## Check for updates

Open **About**, then click **Check for updates**. This explicitly checks the public GitHub latest stable release; no Azure credentials are sent. If newer, click **Open release**, download and verify the checksum, and extract into a fresh folder after finishing your transfers. Nothing is installed automatically. A failed or rate-limited check does not stop transfers. The displayed app version and launcher metadata come from one package version; there is no separate sidebar version.
