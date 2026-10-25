# GLOME QA & Security Audit — Findings Schema (v1)

All auditors MUST write a JSON array to their assigned file. No prose outside JSON.
Each element:

```json
{
  "id": "SRV-001",
  "title": "Concise, specific title (what + where)",
  "severity": "critical | high | medium | low | info",
  "category": "security | bug | missing-feature | data-integrity | performance | accessibility | configuration | ux",
  "area": "server | client | infra | live",
  "files": ["server/src/middlewares/auth.middleware.js"],
  "line_refs": "server/src/middlewares/auth.middleware.js:34-47",
  "evidence": "Exact code snippet (3-12 lines) or exact HTTP request/response proving the issue. Verbatim, not paraphrased.",
  "impact": "What an attacker/user can do; business impact.",
  "reproduction": "Numbered, deterministic steps (request or UI flow).",
  "remediation": "Concrete fix, ideally with code-level guidance.",
  "confidence": "confirmed | likely",
  "cwe": "CWE-XXX (optional)",
  "cvss": "e.g. 8.1 High (optional, estimate)",
  "screenshot_target": "UI page + selector to highlight, or null",
  "live_verifiable": true
}
```

Severity rubric:
- critical: auth bypass, account takeover, RCE, exposed secrets/credentials, mass data exposure, payment/price manipulation.
- high: privilege escalation, IDOR on sensitive data, stored XSS, missing authorization on admin/module endpoints, weak crypto/session flaws, brute-forceable admin auth.
- medium: missing CSP/security headers with real exploit path, verbose error/stack leakage, CSRF, rate-limit gaps, information disclosure, functional endpoint broken in a core flow.
- low: defense-in-depth gaps, minor bugs, weak defaults, cosmetic/data inconsistencies.
- info: enhancements, missing features, best-practice suggestions.

Rules:
- Cite real file:line. Never invent line numbers; verify with the read tool.
- Deduplicate: one finding per root cause. Mention all affected files in `files`.
- Prioritise exploitable/confirmed issues over theoretical ones.
- Redact live secrets/tokens/passwords in evidence (show `eyJ...<redacted>`), but note where they leak.
- Do not modify application source code. Only write your findings file (plus scratch files under audit/tmp/<yourname>/).
- Live production testing must be NON-DESTRUCTIVE: no data deletion, no password changes, no order creation, no more than 3 login attempts total (lockout = 5 failures / 15 min).
