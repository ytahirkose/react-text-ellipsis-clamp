# Security Policy

## Supported Versions

| Version | Supported |
| --- | --- |
| 1.8.x (latest patch) | Yes |
| 1.7.x | Security fixes only |
| < 1.7.0 | No |

Runtime support: React `>= 16.14.0` and Node.js `>= 18` (for SSR). CI runs the unit tests on the supported
Node.js release lines (22, 24, 26) and smoke-tests the packed tarball on Node 18, 24 and 26 with React 16.14,
17, 18 and 19. End-of-life Node.js lines (18, 20) stay in `engines` and keep the smoke test, but are not a
target for fixes that would require changing the published code for them alone.

## Reporting a Vulnerability

Please do **not** open a public GitHub issue for security vulnerabilities.

Instead, report suspected vulnerabilities privately through GitHub private vulnerability reporting (`https://github.com/ytahirkose/react-text-ellipsis-clamp/security/advisories/new`, preferred) or by emailing `ytahirkose@gmail.com`.

Include:
- Affected version and React/browser environment
- Minimal reproduction steps or proof of concept
- Expected vs actual behavior and potential impact

This project has one maintainer. Expect a first answer within a week.

## Security Model

- **Zero runtime dependencies:** Only `react` (`>=16.14.0`) is required as a peer dependency; no third-party network, storage, or parsing packages are bundled.
- **No HTML injection:** `<Ellipsis>` renders React nodes and text nodes only (`textContent` / `textNode.data` in the temporary measurement probe; the probe copies only the `lang` attribute value of an ancestor). It never uses `dangerouslySetInnerHTML`, `innerHTML`, `eval`, or `new Function`.
- **Safe attributes:** Native `title` tooltips are passed as standard React props and escaped by React. Cloned inline toggle probes strip root `id` attributes and are always removed inside a `finally` block.
- **Content Security Policy:** The component sets inline styles through React and the DOM style API. Server-rendered `style` attributes need `style-src-attr 'unsafe-inline'` (or `style-src`) under a strict policy. No script, `eval` or Trusted Types exception is needed.
- **No network or storage access:** The library performs no HTTP requests, telemetry, cookies, `localStorage`, or filesystem operations.
- **No Node-only globals:** Published declarations and bundles rely exclusively on standard browser/DOM and React APIs (with safe SSR guards).
- **Pass-through attributes:** native attributes you pass (`...rest`), including a `dangerouslySetInnerHTML` of your own, are forwarded to the element unchanged; sanitize such input yourself.

## Release Integrity

- The release workflow only releases commits on `main`, builds with a read-only token, without caches and with `npm ci --ignore-scripts`, packs the tarball right after the build (before tests run) and records its SHA-256, which the publish job re-checks.
- Publishing uses npm trusted publishing (GitHub Actions OIDC, no long-lived npm token) from the `npm` GitHub environment, with a provenance attestation. Verify it with `npm audit signatures`. 1.8.6 is the first release with provenance; earlier ones carry none.
- GitHub Actions are pinned by commit SHA; Dependabot proposes npm and Actions updates after a 7-day cooldown.
