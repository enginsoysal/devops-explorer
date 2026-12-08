# Releasing

## Before tagging

1. Review the scope and update `README.md`, `docs/`, `SECURITY.md`, and `CHANGELOG.md` in English.
2. Ensure `package.json` and `package-lock.json` have the intended version and exact direct dependency versions.
3. Run `npm ci`, `npm test`, `npm run build`, `npm run test:ui`, and `npm audit`.
4. Run the authorized live integration test when upload or authentication behavior changes. It creates synthetic files and package versions in a dedicated private sandbox; do not run it against a production project.
5. Regenerate `THIRD_PARTY_NOTICES.md` using `npm run notices` after bundled dependencies change.
6. Confirm no secrets, real packages, or local test artifacts are staged in Git.

## Automated Windows build

The Windows workflow builds and tests the project on pushes and pull requests. A `v*` tag also builds a portable ZIP, smoke-tests the packaged executable, and publishes it as a GitHub Release, with `SHA256SUMS.txt`. Release notes are read from `docs/RELEASE-NOTES.md` in that tag. Actions are pinned to commit SHAs.

```powershell
git tag v0.4.2
git push origin v0.4.2
```

Release upload uses GitHub CLI with the workflow's short-lived token. No personal token or signing certificate is embedded. The workflow fails before publishing if tests or the build fail. If publishing fails after a draft/release has been created, inspect it and its assets before retrying; do not silently replace published assets.

## Local packaging

```powershell
npm run package
Get-FileHash release/DevOps-Explorer-0.4.2-windows-x64.zip -Algorithm SHA256
```

The complete portable directory contains the native launcher executable and `Open in browser.cmd` at its root, with the Electron runtime in `app/`, notices and guides in `docs/`, and the browser shortcut in the root. Users must extract all files. There is no installer or automatic updater in 0.4.2.

## Signing and provenance

The initial release is unsigned. State this clearly in release notes. Checksums are integrity checks, not publisher signatures. Do not claim deterministic/reproducible byte-identical builds or an independent security audit. Future signing can be added when a suitable publisher identity and certificate are available.

## Validate the published release

Download the GitHub-built ZIP, verify its published hash, extract it, and run a packaged application smoke test. Verify both desktop and local browser modes. Record actual results in `docs/TESTING.md`; never substitute a source-only check for a packaged smoke test.

The packaging script compiles `launcher/Launcher.cs` with the Windows .NET Framework C# compiler, assembles the clean directory, validates the root layout, and creates the ZIP using .NET compression. The script generates the launcher assembly/file/informational versions from `package.json`; the UI imports that same version and the runtime uses `app.getVersion()`. Do not hardcode a separate sidebar or launcher version.

## Packaging dependency resolution (0.4.2)

The committed `.npmrc` disables automatic peer installation. The project explicitly declares its Windows portable/ZIP build dependencies and does not install the unused Squirrel installer peer or its obsolete temp/rimraf/glob chain. `@electron/asar` is overridden to 4.3.4, with patched glob resolved in the lockfile. Use Node.js 24 and normal `npm ci`; retain the repository npm configuration. No audit threshold is relaxed. Changes to packaging targets require reviewing their explicit dependencies. Both a local unpacked build and the tagged portable build must pass the packaged application smoke test.
