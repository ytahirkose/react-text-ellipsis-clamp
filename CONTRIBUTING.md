# Contributing to react-text-ellipsis-clamp

Thank you for your interest in contributing to react-text-ellipsis-clamp! This document provides guidelines and information for contributors.

## Code of Conduct

This project and everyone participating in it is governed by our Code of Conduct. By participating, you are expected to uphold this code.

## How to Contribute

### Reporting Bugs

Before creating bug reports, please check existing issues as you might find out that you don't need to create one. When you are creating a bug report, please include as many details as possible:

- Use a clear and descriptive title
- Describe the exact steps to reproduce the problem
- Provide code examples that reproduce the issue
- Describe the behavior you observed after following the steps
- Explain which behavior you expected to see instead and why
- Include screenshots and animated GIFs if possible
- Include your environment details (OS, browser, React version, etc.)

### Suggesting Enhancements

Enhancement suggestions are tracked as GitHub issues. When creating an enhancement suggestion, please include:

- Use a clear and descriptive title
- Provide a step-by-step description of the suggested enhancement
- Provide specific examples to demonstrate the steps
- Describe the current behavior and explain which behavior you expected to see instead
- Explain why this enhancement would be useful
- List some other applications where this enhancement would be useful

### Pull Requests

1. Fork the repository
2. Create your feature branch (`git checkout -b feature/amazing-feature`)
3. Make your changes
4. Add tests for your changes
5. Ensure all tests pass (`npm test`)
6. Run type checking (`npm run typecheck`)
7. Build the package (`npm run build`)
8. Commit your changes (`git commit -m 'Add some amazing feature'`)
9. Push to the branch (`git push origin feature/amazing-feature`)
10. Open a Pull Request

## Development Setup

1. Clone the repository:
   ```bash
   git clone https://github.com/ytahirkose/react-text-ellipsis-clamp.git
   cd react-text-ellipsis-clamp
   ```

2. Install dependencies (Node.js >= 20 for development; the lockfile is committed):
   ```bash
   npm ci
   ```

3. Run tests:
   ```bash
   npm test
   ```

4. Run type checking:
   ```bash
   npm run typecheck
   ```

5. Build the package (also runs `scripts/verify-dist.mjs`) and check the size budget:
   ```bash
   npm run build
   npm run size:check
   ```

6. Optional: smoke-test the packed tarball against React 16.14, 17, 18 and 19 (needs network):
   ```bash
   npm run smoke:react
   ```

## Coding Standards

- Use TypeScript for all new code
- Follow the existing code style and formatting
- Write meaningful commit messages
- Add tests for new functionality
- Ensure all tests pass before submitting
- Update documentation for new features
- Use conventional commit messages when possible

## Testing

- All new features must include tests
- Tests should be written using Jest and React Testing Library
- Aim for high test coverage
- Test both happy path and edge cases
- Include accessibility tests where applicable

## Documentation

- Update README.md for new features
- Add examples for new functionality
- Update API documentation
- Include TypeScript type information
- Add JSDoc comments for complex functions

## Release Process

1. Update the version in `package.json` / `package-lock.json` (`npm version <x.y.z> --no-git-tag-version`),
   `llms.txt`, `llms-full.txt`, the demo badge and the esm.sh URL in `examples/basic-usage.html`
2. Update `CHANGELOG.md` with new features/fixes
3. Merge to `main`, then tag that commit `v<x.y.z>` and push the tag
4. The Release workflow (`.github/workflows/release.yml`):
   - `verify`: read-only token, no cache, `npm ci --ignore-scripts`, checks that the tag matches
     `package.json`, runs typecheck, lint, tests, build and size check, then `npm pack`;
   - `publish`: publishes that exact tarball with **npm trusted publishing** (OIDC, npm >= 11.5.1) and
     `--provenance`. No npm token is stored in the repository;
   - `release`: creates the GitHub release.

One-time setup for trusted publishing (maintainer): on npmjs.com → package → Settings → Trusted publisher,
add GitHub Actions with repository `ytahirkose/react-text-ellipsis-clamp`, workflow `release.yml` and
environment `npm`; then set the repository variable `NPM_TRUSTED_PUBLISHING` to `true`. Until that variable
is set the `publish` job is skipped.

Fallback (trusted publishing not configured): publish manually from a clean checkout of the tag with
`npm publish` (`prepublishOnly` runs typecheck, lint, tests and build). Such releases have no provenance.
Do not do both for the same version.

## Questions?

If you have any questions about contributing, please open an issue or contact the maintainers.

Thank you for contributing! 🎉
