# Security Policy

## Supported Versions

| Version | Supported |
| --- | --- |
| 1.8.x | Yes |
| 1.7.x | Security fixes only |
| < 1.7.0 | No |

## Reporting a Vulnerability

Please do **not** open a public GitHub issue for security vulnerabilities.

Instead, report suspected vulnerabilities privately by emailing `ytahirkose@gmail.com` or using GitHub Security Advisories on the repository (`https://github.com/ytahirkose/react-text-ellipsis-clamp/security/advisories/new`).

Include:
- Affected version and React/browser environment
- Minimal reproduction steps or proof of concept
- Expected vs actual behavior and potential impact

We aim to acknowledge reports within 72 hours and provide a remediation plan or patch release as soon as practicable.

## Security Model

- **Zero runtime dependencies:** Only `react` (`>=16.14.0`) is required as a peer dependency; no third-party network, storage, or parsing packages are bundled.
- **No HTML injection:** `<Ellipsis>` renders React nodes and text nodes only (`textContent` / `textNode.data` in the temporary measurement probe; the probe copies only the `lang`/`dir` attribute values of an ancestor). It never uses `dangerouslySetInnerHTML`, `innerHTML`, `eval`, or `new Function`.
- **Safe attributes:** Native `title` tooltips are passed as standard React props and escaped by React. Cloned inline toggle probes strip root `id` attributes and are always removed inside a `finally` block.
- **No network or storage access:** The library performs no HTTP requests, telemetry, cookies, `localStorage`, or filesystem operations.
- **No Node-only globals:** Published declarations and bundles rely exclusively on standard browser/DOM and React APIs (with safe SSR guards).
