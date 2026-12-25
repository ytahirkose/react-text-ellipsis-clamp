# Releasing react-text-ellipsis-clamp

`.github/workflows/release.yml` publishes pushed `v*` tags using npm trusted publishing (OIDC) with SLSA provenance attestation.

## One-time setup

1. On npmjs.com (`https://www.npmjs.com/package/react-text-ellipsis-clamp/access`), register **Trusted Publisher → GitHub Actions**:
   - Owner: `ytahirkose`
   - Repository: `react-text-ellipsis-clamp`
   - Workflow filename: `release.yml`
   - Environment: `npm`
2. Ensure GitHub Environment `npm` exists (`Settings → Environments → npm`).

## Each release

1. Bump version (`npm version X.Y.Z --no-git-tag-version`), update `CHANGELOG.md`, `demo/index.html`, `llms.txt`, `llms-full.txt`, and `examples/basic-usage.html`.
2. Run `npm run typecheck && npm run lint && npm test && npm run build && npm run size:check`.
3. Push `main`, then `git tag vX.Y.Z && git push origin vX.Y.Z`.
