# Authentication

## Microsoft account and tenant selection (0.1.1)

Each Azure DevOps organization belongs to a Microsoft Entra tenant. Your default Azure CLI account/tenant can work for one organization and fail for another. Version 0.1.1 detects the organization's tenant from an unauthenticated Azure DevOps challenge and explicitly requests a token for that tenant. The discovery request sends no Azure credentials and does not follow redirects.

Choose one of these sign-in methods:

- **Existing Azure CLI sign-in:** uses a cached identity for the detected tenant. It does not silently fall back to the default tenant.
- **Sign in / switch Microsoft account:** runs Microsoft sign-in through `az login --tenant <detected-tenant> --allow-no-subscriptions`. Complete the Microsoft account picker and MFA using the work account authorized for the organization. This is an explicit interactive operation and updates Azure CLI's normal sign-in cache/default context.
- **Personal Access Token:** use a PAT created for the selected organization, subject to your company's policies.

The **Tenant (optional)** field overrides detection with a tenant GUID or domain. An Azure subscription is not required merely to access Azure DevOps. Account membership, guest invitations, Conditional Access, device compliance, MFA, and organization restrictions remain enforced by Microsoft. The application cannot bypass them.

In 0.2.0, if the default cached account cannot supply the tenant token, the app tries cached Azure CLI profiles belonging to that tenant without changing the default profile. It does not silently try unrelated tenants. Explicit Microsoft sign-in is still required if those cached identities need MFA or lack access.

If the organization rejects a valid token, choose account switching rather than repeatedly reconnecting the same cached identity. The error now distinguishes organization/account access from a generic expired-token message. Tenant discovery is a best-effort service challenge; if unavailable, specify the tenant explicitly or use a PAT.

## Personal Access Tokens

Create a short-lived PAT through Azure DevOps **User settings → Personal access tokens**. Minimum access depends on organizational policy:

- Project discovery: project read permission and, where required, **Project and Team: Read**.
- Git browsing/upload: **Code: Read & write**, plus repository read/contribute rights.
- Universal Package browsing/publishing: **Packaging: Read & write**, plus feed publisher/contributor rights.

No organization administrator access is required. The app does not save PATs in settings, browser storage, or logs. It clears the input after successful connection and retains the credential in backend memory for the session. Managed-runtime memory clearing is not guaranteed secure erase.

## Consistent publishing identity

Both PATs and Microsoft Entra access tokens are passed to Azure CLI publishing through its `AZURE_DEVOPS_EXT_PAT` environment variable. This makes package publishing use the same validated credential as browsing, rather than a different cached CLI identity. Credentials are not command-line arguments. Child processes necessarily receive the credential during publishing. Azure CLI telemetry collection is disabled in these child processes.

The application does not implement credential persistence. Azure CLI separately manages its own sign-in cache and ArtifactTool cache, including after an explicit interactive sign-in. Tokens expire; reconnect when required.

## Browser mode

The local server listens on `127.0.0.1` and requires a random per-launch secret, delivered in the launch URL fragment and stored in the tab's `sessionStorage`. That secret authorizes the local application; it is not an Azure credential. Do not share the launch URL. The fragment is removed after loading.

Host and Origin checks protect the local API; no wildcard CORS access is allowed. Azure credentials are not returned by the backend. A user-entered PAT passes through the local browser request once, and its input is cleared after connection.

## Verified upload identity (0.3.0)

The app reads the authenticated user from the selected organization's `_apis/connectionData?connectOptions=1` endpoint using exactly the active credential. It displays the name and email after connecting and in **Review your upload → Uploading as**. A PAT identifies its owner, not whichever account is open in Edge. Microsoft sign-in and MFA still use the selected organization's tenant.

For both REST and built-in-engine uploads, that verified name and email become **author and committer**. The commit message remains `Upload files with DevOps Explorer` unless you edit it. The app does not use a fixed application author, global Git settings, Windows account, or manually entered identity. It rechecks the identity during preparation and immediately before upload; changes require reconnection and a new review. Missing usable identity information stops the operation instead of inventing an email. Existing commits are not rewritten.

These are Git metadata fields, not a cryptographic signature or tamper-proof audit trail. Azure separately records the authenticated pusher. Use Azure's server records for auditing; shared credentials identify their owner rather than the human operating them. Universal Packages use the same validated credential, without Git author/committer fields.
