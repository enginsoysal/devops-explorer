# Screenshots and sharing images

The README uses current product captures from `docs/images/`:

- `desktop.png`: local and remote file explorers with a reviewed selection ready to prepare.
- `upload-review.png`: destination, file preview and fictional verified uploader.
- `transfer-details.png`: confirmed demo result, expandable diagnostics, Copy logs and Auto-scroll.
- `social-preview.png`: 1280 × 640 sharing card, under 1 MB, using the current interface and existing project colors.

All organizations, accounts, repository responses, filenames and package contents are synthetic. The native backend prepares the actual demo selection; no live Azure connection or upload occurs. The visible local path is deliberately replaced with `C:\Packages` to avoid publishing a private Windows user directory. The captures are product demonstrations, not evidence of a real customer upload. Never publish customer packages, live account details, tokens or screenshots containing confidential paths.

## Regenerate

On the documented Windows development environment with dependencies installed:

```powershell
npm run screenshots
```

This builds the current app, launches an isolated Electron process with mocked Azure responses, captures the explorer/review/diagnostics, and renders `social-preview.html` with the desktop capture using headless Edge. The temporary synthetic files and test processes are cleaned up afterward. The command overwrites only the documented image assets. Review every generated image before committing it. Regenerate when interface or version branding changes.

The sharing card is HTML/CSS and an actual product capture. It contains no AI-generated interface or imaginary features. Source and generated assets remain available in the MIT-licensed repository.

## GitHub link preview

GitHub's repository **Settings → General → Social preview** uses `social-preview.png`. Adding a README image alone does not configure this setting. On 2026-12-04 the sharing image was uploaded and visibly verified in that setting.

If the card changes, regenerate the image and upload the new file to that setting. Third-party platforms control their own rendering and may cache earlier previews. You can also attach the sharing PNG directly to a LinkedIn post.

Reference: [GitHub social-preview documentation](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/customizing-your-repositorys-social-media-preview).
