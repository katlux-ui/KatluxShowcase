# [TASK-181] Document protected methods of extensible classes in docs, MCP manifests, and skills

- **Status:** `[ ] TODO`
- **Priority:** `P2`
- **Target Milestone:** `post-opensource`
- **Component / Package:** `apps/showcase`, `@katlux/mcp-helper`, `.agents/skills`

## Problem Statement
Protected methods on extensible Katlux classes (such as `ADataProvider`, `AEncryptedClientProvider`, `CTreeClientDataProvider`, `CAPITreeClientDataProvider`, etc.) are currently not documented in showcase documentation, MCP manifests, or skill files.

While users are not encouraged to rely on internal hooks by default, those who extend Katlux classes for custom behavior should be able to discover and use protected methods without having to read the raw source code.

## Scope
- `apps/showcase/pages/**`
- `packages/katlux-mcp-helper/scripts/manifests/**`
- `.agents/skills/**`

## Acceptance Criteria
1. Protected methods of extensible Katlux classes (e.g., DataProviders, CacheProviders, EncryptionProviders) are documented in showcase docs, MCP manifests, and skill files.
2. Documentation clearly marks these methods as `protected` / advanced extension hooks for subclassing rather than standard public API.
3. MCP manifests are rebuilt (`npm --workspace=@katlux/mcp-helper run build:manifests`) and synced with the updated documentation.

