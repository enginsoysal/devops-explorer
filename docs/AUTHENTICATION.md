# Authentication

## Personal Access Tokens

Create a PAT in Azure DevOps **User settings → Personal access tokens**. Use a short expiry and select the intended organization.

Minimum functional access depends on destination and organizational policy:

- Project discovery: project read permission and, where required, **Project and Team: Read**.
- Git browsing/upload: **Code: Read & write**, plus repository read/contribute rights.
- Universal Package browsing/publishing: **Packaging: Read & write**, plus the feed's publisher/contributor role.

The app does not need organization administrator access. It cannot grant permissions or bypass branch protection.

The token is sent over HTTPS only to the official Azure DevOps hosts constructed by the app. It is not stored in a settings file, browser local storage, repository, or log by DevOps Explorer. It is cleared on disconnect and exit, though memory clearing in a managed runtime is not a guaranteed secure erase.

For Artifacts, the token is passed to the official Azure CLI child process using `AZURE_DEVOPS_EXT_PAT`, not as a command-line argument. Child processes necessarily receive that credential for the duration of publishing. The app disables Azure CLI telemetry collection in those child processes. Other CLI configuration and credentials may already exist on the user's computer.

## Existing Azure CLI sign-in

The app runs the equivalent of:

```powershell
az account get-access-token --resource 499b84ac-1321-427f-aa17-267ca6975798
```

The returned Entra token stays in backend memory. Run `az login` beforehand in the correct tenant. Tokens expire; reconnect when required. Authentication is not refreshed silently in 0.1.0.

Artifacts publishing uses Azure CLI's existing Azure DevOps credentials. If an environment variable or previously stored DevOps PAT is configured externally, Azure CLI may use it instead of your Entra identity. Ensure your CLI configuration points to the intended identity. Use PAT mode when you need the app to pass an explicit credential for both browsing and publishing.

## Browser mode

The local server listens only on `127.0.0.1`. Every API request requires a random per-launch secret, delivered in the launch URL fragment and kept in the tab's `sessionStorage`. That secret authorizes access to the local app; it is not an Azure credential. Do not share the launch URL. The fragment is removed from the visible URL after loading.

Requests with a different Origin or Host are rejected. There is no wildcard CORS access. Azure access tokens and PATs are not returned by the backend. A user-entered PAT passes through the local browser request once, and its input field is cleared after connection.
