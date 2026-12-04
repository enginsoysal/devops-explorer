# Contributing

Keep the product focused on a straightforward two-pane uploader. Discuss larger features before implementing them.

## Local checks

```powershell
npm ci
npm test
npm run build
npm audit
```

Use synthetic files for tests. Never commit tokens, customer packages, private account data, or connection configuration.

## Documentation policy

**All documentation must be in English and stay current with the implementation.** Update the relevant Markdown files in the same pull request when changing UI behavior, limits, authentication, commands, dependencies, security boundaries, or release procedures. Add user-visible changes to `CHANGELOG.md`. Describe checks actually performed; do not imply a live integration test passed when only mocks were used.

## Pull requests

Explain the user-visible change, its reason, relevant risks, and validation. Preserve the MIT License and third-party notices. Small focused changes are easier to review. Follow the contributor/agent rules in `AGENTS.md`.
