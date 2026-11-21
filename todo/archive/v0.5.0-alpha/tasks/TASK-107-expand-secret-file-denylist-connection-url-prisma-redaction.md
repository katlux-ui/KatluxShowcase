# [TASK-107] Expand Secret File Denylist & Connection URL / Prisma Redaction

- **Status**: `[x] CLOSED`
- **Priority**: `P0 (Critical)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: @katlux/mcp-core
- **Type**: `BUG`
- **Assignee**: Unassigned
- **Updated**: 2026-11-19

---

## 1. Objective

BUG-112 (Part 3/4): isDenylistedPath (pathConfinement.ts:58) only checks base === '.env' || base.startsWith('.env.'), missing .envrc, .env_local, .env-prod, *.env, .dev.vars, SSH/TLS/PGP keys, kubeconfig, cloud/package-manager credentials, and master.key. Furthermore, redactSourceSecrets (redact.ts:113-216) only redacts user:pass@ on 10 hardcoded scheme names and narrow variable suffixes, missing Prisma datasource url/directUrl/shadowDatabaseUrl, *_URL/*_URI assignments, generic scheme://user:pass@host URIs, and secret query parameters.

---

## 2. Scope & Requirements

- Expand SECRET_DENYLIST_PATTERNS and isDenylistedPath in packages/katlux-mcp-core/src/utils/pathConfinement.ts.
- Expand redactSourceSecrets and redactCommentMessage in packages/katlux-mcp-core/src/introspection/redact.ts.

---

## 3. Acceptance Criteria

- [x] Expand SECRET_DENYLIST_PATTERNS and isDenylistedPath in packages/katlux-mcp-core/src/utils/pathConfinement.ts (L19-L98) to block all .env* and *.env files (.envrc, .env_local, .env-prod, *.env, .dev.vars) as well as id_ecdsa*, id_dsa*, id_ed25519_sk*, .ssh/*, *.crt, *.cer, *.der, *.csr, *.asc, *.gpg, *.pgp, *.age, *.kdbx, *.ovpn, kubeconfig*, .kube/*, .pypirc, .yarnrc*, .gemrc, .git-credentials, .pgpass, .my.cnf, .s3cfg, .aws/*, .gcloud/*, and master.key.
- [x] Expand redactSourceSecrets and redactCommentMessage in packages/katlux-mcp-core/src/introspection/redact.ts (L113-L225) to redact: (a) credentials in any [a-z][a-z0-9+.-]*://user:password@host URI regardless of scheme name, (b) secret URI query parameters ([?&](?:password|passwd|secret|token|auth_?token|access_?token|api_?key|client_?secret|key)=...), and (c) Prisma datasource url / directUrl / shadowDatabaseUrl and connection URL assignments (DATABASE_URL, DIRECT_URL, SHADOW_DATABASE_URL, REDIS_URL, MONGODB_URI, WEBHOOK_URL) while preserving env("...") and ${...} placeholders.
