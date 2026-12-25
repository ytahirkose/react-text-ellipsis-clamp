# Contributing

## Bugs and ideas

Open an [issue](https://github.com/ytahirkose/react-text-ellipsis-clamp/issues). For a bug, include the browser, the React version, and a small example that shows it. Report security problems privately, as described in [SECURITY.md](SECURITY.md).

## Setup

Development needs Node.js `^20.19 || ^22.13 || >=24` (ESLint 10 requires it).

```bash
git clone https://github.com/ytahirkose/react-text-ellipsis-clamp.git
cd react-text-ellipsis-clamp
npm ci
```

## Before you open a pull request

```bash
npm run typecheck
npm run lint
npm test
npm run build
npm run size:check    # run after the build
npm run smoke:react   # optional, needs network: renders the packed tarball with React 16.14 to 19
```

- Add a test for every fix or feature. jsdom has no layout, so tests mock element sizes. Check layout changes in a real browser too.
- If you add or change a prop, update its TSDoc, `docs/GUIDE.md`, `llms.txt`, `llms-full.txt`, the file in `skills/` and `CHANGELOG.md`.
- Do not add runtime dependencies.

## Release Process

1. Update the version in `package.json` / `package-lock.json` (`npm version <x.y.z> --no-git-tag-version`),
   `llms.txt`, `llms-full.txt`, the demo badge and the esm.sh URL in `examples/basic-usage.html`
2. Update `CHANGELOG.md` with new features/fixes
3. Merge to `main`, then tag that commit `v<x.y.z>` and push the tag
4. The Release workflow (`.github/workflows/release.yml`):
   - `verify`: read-only token, no cache, checks that the tagged commit is on `main` and that the tag matches
     `package.json`, runs `npm ci --ignore-scripts` and the build, packs and uploads the tarball (its SHA-256 is
     written to the job summary) **before** running the size check, typecheck, lint and tests;
   - `publish`: re-checks the tarball's SHA-256 and publishes that exact file with **npm trusted publishing**
     (OIDC, npm >= 11.5.1) and `--provenance`: dist-tag `next` for prereleases (`x.y.z-beta.1`), `latest`
     otherwise. If the version is already on npm it skips with a notice. No npm token is stored anywhere;
   - `release`: creates the GitHub release (marked as prerelease for prerelease versions) once `verify` passed
     and `publish` succeeded or was skipped.

One-time setup for trusted publishing (maintainer, all steps required):
1. GitHub → Settings → Environments → `npm`: deployment branches and tags → "Selected" with the tag rule `v*`,
   and add yourself as a required reviewer (each publish then waits for your approval).
2. GitHub → Settings → Rules → new tag ruleset for `v*`: restrict creation, update and deletion to maintainers.
3. npmjs.com → package → Settings → Trusted publisher → GitHub Actions: repository
   `ytahirkose/react-text-ellipsis-clamp`, workflow `release.yml`, **environment `npm`** (mandatory: a tag push
   runs the workflow file from the tagged commit, so the protected environment is what binds publishing to
   an approved release). Then set publishing access to "Require two-factor authentication and disallow tokens".

Fallback (trusted publishing not configured): publish manually from a clean checkout of the tag with
`npm publish` (`prepublishOnly` runs typecheck, lint, tests and build). Such releases have no provenance.
Do not do both for the same version.
