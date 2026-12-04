# Contributor and agent instructions

- Keep the product focused on browsing and uploading files. Do not add editors, installers for uploaded software, telemetry, or background services.
- All documentation, code comments, UI text, release notes, and commit messages must be in English.
- Update the relevant Markdown documentation in the same change as behavior, configuration, commands, limitations, or dependencies. Update `CHANGELOG.md` for user-visible changes.
- Keep the project MIT licensed. Preserve required dependency license notices.
- Never commit application packages, credentials, access tokens, personal account details, or customer data. Test only with synthetic files in an explicitly authorized test destination.
- Keep Azure DevOps credentials in the main process. Do not persist tokens or return them to the UI.
- Do not interpolate user-controlled values into shell commands. Use argument arrays or the existing constant-script Azure CLI bridge.
- Run `npm test`, `npm run build`, and `npm audit` before a release. Run the documented UI and authorized Azure integration tests when modifying their respective flows.
- Document unsigned binaries accurately. Checksums are integrity checks, not proof of publisher identity. Never instruct users to disable security software or corporate policy.
- Do not claim a hosted web application exists: 0.1.0 browser mode is a local loopback application.
