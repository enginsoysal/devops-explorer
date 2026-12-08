# Testing

## 0.2.1 final validation

23 automated tests passed on Windows x64, including a real regression test with staged files named `git.exe` and `git-lfs.exe`. The installed Git tool, installed Git LFS tool, and actual LFS clean filter worked from that directory without executing the staged files. The build, desktop UI, large-upload review choices, browser UI, and audit (0 reported vulnerabilities) passed.

The final pinned-tool implementation also passed the authorized live native upload test: 1,002 files, a 51 MiB binary, exact source SHA-256 in the remote LFS pointer, fresh resolved-content download with the same size/hash, and rejection of a stale reviewed branch head. The earlier 0.2.0 release was withdrawn during final validation; use 0.2.1.

The [0.2.1 release workflow](https://github.com/enginsoysal/devops-explorer/actions/runs/47318476714) passed. The published ZIP was downloaded and its checksum verified; the extracted native launcher, desktop UI, large-upload review, and local browser UI passed smoke tests. Published ZIP SHA-256: `3259aed9370db78d3e1d77a837a36dc1c368a0c721a30dabe545af84ceefcfb4`.

## 0.2.0 validation

On 2026-12-04, 22 automated tests passed. They include alphabetical sorting across API pages, natural numeric/case-insensitive ordering, native Git credential/path boundaries, batched LFS pointer parsing, and real Git lookup of filenames containing spaces and brackets. The TypeScript/Vite build and dependency audit passed (0 reported vulnerabilities).

The desktop UI accepted a 51 MiB selection instead of rejecting it. The review test verified both choices: explicit Git LFS configuration consent, or repository rules only without a replacement size gate. Normal upload review and local browser UI tests also passed.

The opt-in native integration test uploaded 1,002 generated files, including a 51 MiB binary, to the authorized private sandbox. It verified the remote LFS pointer against the original SHA-256, downloaded the actual content using Azure's `resolveLfs` endpoint, and confirmed the exact original size/hash. A stale reviewed branch head was rejected. No customer application files were used or executed.

Run this authorized write test with `DEX_TEST_ORG` and `DEX_TEST_PROJECT` set as described below, then `npm run test:git:azure`. It leaves generated remote fixtures for inspection. It does not impose an application file-size/count maximum. The native implementation uploads only selected LFS object IDs and stages files with bounded I/O concurrency; this is scheduling, not a file-count cap.

## 0.1.1 validation

- 14 automated tests passed, including credential-free tenant discovery, explicit tenant token selection, account-switch command construction, and safe sign-in errors.
- TypeScript/Vite build, desktop UI, browser UI, and dependency audit passed (0 reported vulnerabilities).
- The updated full application passed live Git and Universal Package upload tests in the authorized private sandbox. Publishing with the same Entra token as browsing was verified.
- Transavia's separate tenant was discovered through an unauthenticated service challenge. No usable cached account existed for that tenant, so actual Transavia sign-in requires the user's Microsoft account selection/MFA and has **not** been verified as successful. No Transavia writes were performed.
- Packaging now verifies that only the native launcher is a root file. The release workflow tests the packaged runtime and the native launcher's ability to start it from `app/`.

To test the clean native launcher locally after packaging, run `node scripts/launcher-smoke.cjs`. To test the packaged runtime, set `DEX_PACKAGED_EXE` to `release/portable-0.1.1/app/DevOps Explorer.exe` and run `npm run test:ui`.

The [0.1.1 Windows release workflow](https://github.com/enginsoysal/devops-explorer/actions/runs/47310121117) passed, including packaged runtime and native launcher tests. The published ZIP was downloaded again; its SHA-256 matched the published checksum and its native launcher passed the clean-root/startup smoke test. SHA-256: `87129ab1e70b1376fc62519a8ce3ec0ecc056aa44eef35822e96ccf8f7f1f5fb`.

## Automated checks

```powershell
npm test
npm run build
npm run test:ui
npm audit
```

`npm test` uses Node's built-in test runner to check destination validation, binary preservation, local-file change detection, symlink/junction exclusion, permission errors, Git request concurrency, package validation, and local browser transport authorization/origin/path boundaries.

`npm run test:ui` launches the actual Electron application with synthetic Azure API responses. It drives connection, local folder selection, project/repository selection, review, upload, and the confirmed result, and checks the exact binary payload sent by the main process. It also checks the built frontend through the real loopback transport in headless Microsoft Edge. Edge must be installed. No real Azure credentials are used by this test. Temporary fixture files and captured screenshots are excluded from Git.

## Authorized live integration test

This test **writes** synthetic Git commits, creates a test feed if absent, and publishes a new Universal Package version. Run only with explicit authorization in a dedicated private sandbox project. Never use a production repository or real customer package for this test.

Prerequisites: Azure CLI, the `azure-devops` extension, `az login`, and an existing empty or test-only Git repository in the sandbox.

```powershell
$env:DEX_TEST_ORG = 'your-organization'
$env:DEX_TEST_PROJECT = 'DevOps-Explorer-Sandbox'
npm run test:azure
```

The script obtains credentials internally and does not print tokens. It tests:

- Creating nested Git content and verifying a binary file byte-for-byte through the service.
- Rejecting an old branch head, preventing accidental concurrent replacement.
- Updating existing files in a new commit.
- Listing/creating the test feed, publishing/listing a Universal Package, downloading it with the official CLI, and verifying exact binary bytes.

It leaves synthetic remote fixtures for inspection. It removes its local temporary files. Customer application folders are never used.

For the complete application against the same authorized sandbox, run `npm run test:azure:ui` with the same environment variables after the preceding test has created the test feed. This drives the real UI, main-process upload plan, package staging, and CLI publish. It is also a write test and uses only generated fixtures.

To repeat the desktop UI test against a packaged executable rather than the development runtime:

```powershell
$env:DEX_PACKAGED_EXE = (Resolve-Path 'release/win-unpacked/DevOps Explorer.exe').Path
npm run test:ui
Remove-Item Env:DEX_PACKAGED_EXE
```

## Release validation record

Results on Windows x64, 2026-12-04:

- Automated core and local HTTP boundary tests: **9 passed**.
- TypeScript check and Vite production build: **passed**.
- `npm audit`: **0 reported vulnerabilities** at the time checked, including build dependencies.
- Desktop UI smoke test with synthetic service responses: **passed**.
- Browser UI test through authenticated loopback transport in Microsoft Edge: **passed**.
- Live Azure Repos integration in an authorized private sandbox: **passed**, including binary read-back, stale-head rejection, and replacements.
- Live Azure Artifacts integration: **passed**, including publish, listing, download, and binary read-back.
- Full desktop UI against the authorized live sandbox: **passed** for both Git upload and Universal Package staging/publishing.

The live tests used generated fixtures only. No customer application package was uploaded. The local packaged executable smoke test and initial GitHub Windows checks also passed. The tag workflow repeats the packaged smoke test before publishing. Unsigned publisher identity and independent security review remain outside this release.

### Published 0.1.0 verification

- [Tagged Windows build and release workflow](https://github.com/enginsoysal/devops-explorer/actions/runs/47307252783): **passed**, including the packaged executable smoke test.
- [Release v0.1.0](https://github.com/enginsoysal/devops-explorer/releases/tag/v0.1.0): published on 2026-12-04 with the Windows ZIP and checksums.
- The published ZIP was downloaded again, its SHA-256 verified, and its extracted executable passed the desktop UI upload smoke test. The browser frontend/loopback transport test also passed.
- Executable metadata identifies **DevOps Explorer 0.1.0.0**, publisher/company **Engin Soysal**. Authenticode status is **NotSigned**, as documented.
- ZIP size: **153,645,116 bytes**. SHA-256:

```text
3222280edda1b1c94c0b8e33833a21e8ecd172634d02405132dcd84b24516056
```

## 0.2.0 sorting checks

Regression tests cover sorting projects across API pages, case-insensitive natural ordering of all destination selectors, and folder-first ordering in the remote explorer. Existing authentication and upload tests remain applicable. No customer data is used.

Upload review paths, skipped-item lists, sign-in choices, and session transfer entries also use alphabetical ordering. Transfer entries sort by their visible name, then their detail; they are not ordered by time.

## 0.3.0 validation

- Unit/regression coverage adds authenticated-user mapping, missing/unsafe identity rejection, explicit REST author/committer payloads, and real Git commit attribution overriding inherited author/committer variables.
- Diagnostics tests cover UTF-8 and secrets split across single-byte chunks, authorization/Basic/JSON/signed-URL filtering, independent cursors, and retention of chronological session entries.
- Update tests cover semantic numeric/prerelease order, no downgrade, public unauthenticated fixed-host requests, trusted release links, rate limits, offline errors, and unsuitable releases.
- Desktop smoke covers the visible review identity, default-collapsed active/completed/stopped logs, reopening retained details, stale identity blocking submission, consistent version, and explicitly requested update checks. Failed preparation details remain available. Browser transport covers identity/review/upload, retained details without duplicates after reopening, and the manual update check. Large-selection/LFS review remains covered without imposing a size cap.
- Run `node scripts/identity-azure-smoke.cjs` with the authorized sandbox environment variables above to create tiny generated REST/native commits and verify remote author, committer, and server-authenticated pusher against the credential owner. It does not print personal identity values. Actual run on 2026-12-04: **passed** for both routes (commits `49df6083`, `5a683c99`).

On 2026-12-04 the 30 automated tests, TypeScript/Vite build, desktop/browser smoke tests, native launcher smoke test, and live desktop Git/Universal Package flows passed. The manual GitHub check reached the public release endpoint successfully. `npm audit` reported zero vulnerabilities. The generated launcher reports file version `0.3.0.0` and product version `0.3.0`. Published-package and CI results are recorded after release validation. Earlier validation records describe their respective releases.

### Published 0.3.0 verification

- [Tagged Windows checks/build/release workflow](https://github.com/enginsoysal/devops-explorer/actions/runs/47324077357): **passed**, including packaged application and native launcher smoke tests.
- [Release v0.3.0](https://github.com/enginsoysal/devops-explorer/releases/tag/v0.3.0): public Windows ZIP and checksums, published 2026-12-04 from commit `5321129`.
- The published ZIP was downloaded again and its SHA-256 verified. The extracted root launcher and packaged desktop UI passed the identity, verbose-details, update-check, large-review, and failure-path smoke tests. The browser UI/loopback transport test also passed.
- Published launcher metadata: file version **0.3.0.0**, product version **0.3.0**. Root files remain only `DevOps Explorer.exe` and `Open in browser.cmd`.
- An actual public GitHub update check from installed version 0.2.1 correctly reported 0.3.0 available and returned the trusted release URL.
- ZIP size: **158,782,630 bytes**. SHA-256: `9e3849cfdb18b74a4e2f6844d39151951dda8c19cafacc2bf656c8f90d064141`.

Windows executables remain unsigned. Synthetic fixtures only were used; no customer packages were uploaded.

## 0.4.0 validation

The installed Git transport tests were replaced with built-in protocol regression tests. Coverage includes canonical object hashes, large object-size headers, mode/UTF-8-aware tree ordering, binary pack decompression/trailer validation, packet framing, attribute matching/anchoring/quoted UTF-8, nested filter precedence, hostile LFS addresses/credential forwarding, decorative Azure usernames, and a complete mocked descendant push preserving untouched executable/link/submodule modes. A selected file named git.exe is treated only as data.

Desktop/browser smoke tests verify Copy logs receives the entire sanitized timestamped log, default Auto-scroll reaches the bottom of an overflowing log, disabling retains the chosen position, and re-enabling returns to the newest entry. Existing identity, failure, update and large-review tests remain.

Run the authorized synthetic sandbox checks with DEX_TEST_ORG / DEX_TEST_PROJECT:

- `node scripts/identity-azure-smoke.cjs`: REST and engine author/committer/authenticated-pusher round-trip. Passed 2026-12-04; engine commit `a370f988`.
- `npm run test:engine:azure`: 1,002 files including a 51 MiB LFS payload, with PATH cleared after obtaining the credential. Remote pointer and fresh payload SHA-256 match; stale-head rejection passes. This proves Git/Git LFS executables are not used.
- `node scripts/protocol-azure-smoke.cjs`: initialize an empty sandbox repository, upload/read/hash a 41 MiB ordinary Git blob without LFS, and detect unchanged content. Passed 2026-12-04; initial commit `1627dc7d`.

Published-package and CI results are recorded after release verification. Older sections describe their respective releases.

Local 0.4.0 validation on 2026-12-04: 32 automated tests, TypeScript/Vite build, desktop/browser copy/scroll flows, live desktop Git/Artifacts publishing, and the 1,002-file/51 MiB LFS hash round-trip passed. npm audit reported zero vulnerabilities. The latest status parser also streams server packets and sanitizes complete UTF-8 diagnostic lines across packet boundaries.

### Published 0.4.0 verification

- [Tagged Windows workflow](https://github.com/enginsoysal/devops-explorer/actions/runs/47328088415): **passed**, including 32 tests, build, desktop/browser smoke, audit, packaged application and root launcher checks.
- [Release v0.4.0](https://github.com/enginsoysal/devops-explorer/releases/tag/v0.4.0): public ZIP/checksums from commit `0c391b5`, published 2026-12-04.
- The published ZIP was downloaded again, checksum-verified and extracted into a fresh folder. Its root launcher and packaged desktop/browser smoke tests passed, including full-log copying and following appended lines with Auto-scroll enabled/disabled.
- Verified no `git.exe` or `git-lfs.exe` is bundled. Launcher metadata is file version **0.4.0.0**, product version **0.4.0**. Runtime/docs layout remains grouped under subfolders.
- Live desktop Git/Artifacts flows passed. Built-in LFS upload with PATH empty passed for 1,002 files and a 51 MiB payload, including pointer/download hashes and stale-head rejection. A 41 MiB ordinary blob initialized an empty sandbox repository and passed binary hash/no-change checks. Latest identity round-trip engine commit: `df903beb`.
- ZIP size: **158,787,780 bytes**. SHA-256: `d14fe78c8368d8d8fe94161d01e2e5a21c58ac84c077ab673387f42d6a3de4b7`.

Only synthetic fixtures in the authorized private sandbox were used. No customer files were uploaded. Windows executables remain unsigned.

## 0.4.1 validation

- A real local HTTP server verifies actual chunked wire framing (no Content-Length) when requested by the LFS action, fixed-length framing otherwise, and exact binary bodies for both. HTTP 413 includes LFS object/stage context and is not retried automatically.
- Desktop smoke holds an upload pending, opens/closes About, then confirms the same transfer succeeds. Existing clipboard, Auto-scroll, identity, failure-path and browser checks remain.
- The synthetic 1,002-file/51 MiB LFS sandbox round-trip passed with corrected framing, including original/download SHA-256 and stale-head rejection.
- Multi-gigabyte regression uses an explicitly sized generated fixture via `scripts/large-lfs-azure-smoke.cjs`, with `DEX_TEST_ORG`, `DEX_TEST_PROJECT` and `DEX_LARGE_LFS_BYTES`. It uses only an authorized sandbox and checks upload acceptance plus independent downloaded byte count/hash. Original reported case size: 4,255,130,995 bytes; no customer file is read. This leaves an unreferenced synthetic LFS object for inspection and removes the local fixture after testing.

Results for the multi-gigabyte run and published package are recorded after completion. API/software reference: [official Git LFS basic upload framing](https://github.com/git-lfs/git-lfs/blob/main/tq/basic_upload.go).

### Published 0.4.1 and multi-gigabyte verification

- [Tagged Windows workflow](https://github.com/enginsoysal/devops-explorer/actions/runs/47341031720): **passed**, including 33 tests, build, UI checks, audit, packaged application and launcher smoke tests.
- [Release v0.4.1](https://github.com/enginsoysal/devops-explorer/releases/tag/v0.4.1), source commit `bc45144`: public Windows ZIP and checksums, published 2026-12-04.
- The published ZIP was downloaded again, checksum-verified, extracted into a fresh folder, and passed native launcher plus desktop/browser smoke tests. The About test also uses an abort-aware pending request and verifies no cancellation or automatic update request occurs while opening/closing About.
- A generated **4,255,130,995-byte** LFS object, matching the reported failing file's size, was uploaded to the authorized private sandbox using the server-requested chunked framing. **Azure accepted the complete PUT**. A fresh complete download matched the exact byte count and original SHA-256. No installed Git/Git LFS tool or customer file was used; the local multi-gigabyte fixture was removed after testing.
- This confirms corrected framing at the reported size in the sandbox. It does not assert that every Azure organization or intermediary must accept the same size, or that the original organization's HTTP 413 was independently reproduced. Actual service policies remain enforced; no app upload cap or automatic retry was introduced.
- ZIP size: **158,789,072 bytes**. SHA-256: `70cfe5339c5e25a93a267f4ceb9f6774c7e3291327d71b58880888bb628fc1ff`.

Windows executables remain unsigned. Synthetic remote LFS fixtures may remain unreferenced for service retention/inspection; no production branch was changed by the multi-gigabyte object-only test.

## 0.4.2 validation

- A real local HTTP server verifies actual chunked framing for a multi-megabyte repository-pack POST, correct packet/pack bytes, one successful branch update, and no retry/branch change after simulated HTTP 413. Existing small-pack and LFS framing tests remain.
- `node scripts/many-files-azure-smoke.cjs` uses explicitly authorized DEX_TEST_ORG / sandbox DEX_TEST_PROJECT values. It generates 2,880 files totaling 780 MiB with roughly 48% incompressible data, sends one large ordinary pack without LFS, verifies all remote blob IDs and three binary read-backs, and removes local fixtures. Synthetic remote data remains in the dedicated sandbox repository.
- Real Azure results and published-package checks are recorded after completion. This test does not upload customer data or independently reproduce a rejection in the user's organization.

Local 0.4.2 Azure regression on 2026-12-08: **passed** with 2,880 files totaling 780 MiB, one **394,149,620-byte chunked pack**, 2,920 Git objects, all 2,880 remote blob IDs, three byte-for-byte read-backs, and confirmed commit `fa694694`. The app did not use LFS for that fixture. This validates the reported scale in the authorized sandbox, without claiming to reproduce the original organization/proxy rejection.

After the packaging dependency update, fresh npm ci, all 34 tests, production build, npm audit (zero reported vulnerabilities), and the unpacked executable desktop/browser smoke passed locally. No audit threshold was relaxed. Published-package checks follow after tagging.

### Published 0.4.2 verification

- [Tagged Windows checks/build/release](https://github.com/enginsoysal/devops-explorer/actions/runs/48022698935): **passed**, including 34 automated tests, production build, desktop/browser smoke, unchanged strict audit gate, portable packaging and launcher checks.
- [Release v0.4.2](https://github.com/enginsoysal/devops-explorer/releases/tag/v0.4.2): public ZIP/checksums, source commit `c8dc1ad`, published 2026-12-08.
- The published ZIP was downloaded again, checksum-verified and extracted into a fresh folder. Root launcher and packaged desktop/browser smoke tests passed. Launcher metadata: file version **0.4.2.0**, product version **0.4.2**.
- Live sandbox test: **2,880 files / 780 MiB / 394,149,620-byte chunked pack**, 2,920 Git objects, one confirmed commit `fa694694`, all remote blob IDs and three binary read-backs matched. No LFS migration, automatic retry, external Git tool or customer file was used. This confirms compatibility at the reported scale in the authorized sandbox, not universal acceptance by every organization/proxy.
- ZIP size: **159,140,600 bytes**. SHA-256: `45f3323cd98107fc06a7d7ecd24f7d7f8fba40bf61c948ab17cdba3d11fbeb5c`.

Windows executables remain unsigned. Local synthetic upload fixtures were removed; synthetic remote fixtures remain in the dedicated test repository. English behavior, troubleshooting and packaging documentation were updated with the change.
