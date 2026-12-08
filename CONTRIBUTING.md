# Contributing

**English** | [简体中文](CONTRIBUTING.zh-CN.md)

For building and running the extension locally, see the [Development](README.md#development) section in the README.

## CI / Release

The workflows live in [`.github/workflows/`](.github/workflows/) — `ci.yml`, `pr-cleanup.yml`, `release-please.yml` and `publish.yml`. The YAML is the source of truth for what each one does and when it runs; every PR also gets an auto-generated comment with a one-line command to install its test build.

Commits must follow [Conventional Commits](https://www.conventionalcommits.org/) — release-please derives the version bump and `CHANGELOG.md` from them. The PR title is checked by CI.

## One-Time Repository Setup (Secrets)

Automatic publishing needs three repository secrets:

- `VSCE_PAT` — an Azure DevOps PAT with **Marketplace (Manage)** scope. The Marketplace publisher id must equal `"publisher"` in `package.json` (`tanzz`).
- `OVSX_PAT` — a token from [open-vsx.org](https://open-vsx.org) (Eclipse account), with a claimed namespace matching the publisher id.
- `RELEASE_PLEASE_TOKEN` — a PAT with `Contents: write` + `Pull requests: write`. A Release created with the default `GITHUB_TOKEN` cannot trigger another workflow (GitHub's loop-prevention rule), so release-please needs its own token for its Release to reach `publish.yml`.

Run this in your own terminal — don't paste tokens into chat:

```bash
gh secret set VSCE_PAT --repo tzzs/remote-pulse
gh secret set OVSX_PAT --repo tzzs/remote-pulse
gh secret set RELEASE_PLEASE_TOKEN --repo tzzs/remote-pulse
```

Until they are configured, `publish.yml` still builds, tests, packages and attaches the `.vsix` to the Release, and fails only at the Marketplace / Open VSX publish steps. Without `RELEASE_PLEASE_TOKEN`, release-please's own PRs and Releases never trigger `publish.yml` at all. Both are expected before setup is complete.
