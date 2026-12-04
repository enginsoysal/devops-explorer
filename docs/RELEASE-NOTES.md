# DevOps Explorer 0.1.1

## Fixed Microsoft sign-in across organizations

The app now detects the selected organization's tenant and requests its token explicitly. Choose **Sign in / switch Microsoft account** to authenticate with the appropriate work account and complete MFA. An optional tenant ID/domain override is available. The app does not bypass organization permissions or access policies.

## Clean portable folder

```text
DevOps Explorer.exe
app/       Electron runtime and application files
docs/      Start guide, licenses, and English documentation
tools/     Open in browser.cmd
```

Extract the entire ZIP into a **new folder**. Do not overlay it onto the old 0.1.0 flat distribution, which would leave its old runtime files in the root. Start the root executable. Browser mode is available through `tools/Open in browser.cmd` or `DevOps Explorer.exe --web`.

The small root launcher uses the .NET Framework 4.x included with Windows 10/11. Its source is in `launcher/Launcher.cs`. It starts the runtime in `app/` without elevation or a separate runtime installation.

Git and Universal Package upload functionality remains available. Azure CLI is required for Microsoft sign-in and Artifacts publishing; the `azure-devops` extension is also required for packages.

This Windows build remains **unsigned**. Checksums are integrity checks, not publisher signatures. Follow your IT policy; do not disable protective controls.
