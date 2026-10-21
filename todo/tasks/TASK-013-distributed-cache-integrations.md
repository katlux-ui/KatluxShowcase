# [TASK-013] Server-Side Distributed Cache Integrations (Redis, Key-Value DB, Nitro Unstorage)

- **Status**: `[ ] TODO`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.4.0-alpha`
- **Component / Package**: `@katlux/providers` / Cache
- **Assignee**: Unassigned

---

## Description
Investigate and implement adapters for popular industry-standard distributed cache engines to enable horizontal scaling across stateless containers and serverless clusters:
- **Redis / Dragonfly**: Subclass `ACacheProvider` with Redis driver (e.g. `ioredis` or HTTP-based Upstash Redis for serverless/Cloudflare Workers).
- **Database Key-Value Store**: Generic SQL/NoSQL table driver (PostgreSQL, MySQL, SQLite, MongoDB) or ORM adapter (Prisma/Drizzle/Kysely).
- **Nitro Unstorage Integration**: Native bridge connecting Katlux `ACacheProvider` to Nuxt Nitro's built-in `unstorage` drivers (filesystem, memory, redis, cloudflare-kv, vercel-kv, http).

---

## Acceptance Criteria
- [ ] Research and document API ergonomics and connection pooling for distributed cache providers.
- [ ] Implement `CRedisCache` with TTL, prefix namespaces, and graceful fallback on connection drop.
- [ ] Implement `CUnstorageCache` mapping to Nitro storage mount points (`useStorage()`).
- [ ] Verify multi-node cache coherence without process-local state.

---

## Verification
- Integration test suite with Redis testcontainer or mock server.
