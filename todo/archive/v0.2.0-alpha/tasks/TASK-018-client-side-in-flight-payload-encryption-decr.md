# [TASK-018] Client-Side & In-Flight Payload Encryption / Decryption with SSR Security Guards
- **Status**: `[x] DONE`
- **Priority**: `P1 (High)`
- **Completed Date**: 2026-09-24
- **Target Milestone**: `v0.2.0-alpha`
- **Component / Package**: `@katlux/providers` (`RequestProvider`, `AAPIDataProvider`, `CAPIFlatClientDataProvider`, `CAPITreeClientDataProvider`, `EncryptionProvider`)
- **Assignee**: AI Agent & Cagatay
- **Description**:
  Provided an End-to-End (E2E) encryption and decryption pipeline within `@katlux/providers` specifically designed to **prevent GDPR violations on data leaks from the database** (e.g. database breaches, SQL dumps, server storage snooping) by keeping sensitive values encrypted at rest and in transit.
- **Key Implementation Details**:
  - **End-to-End (E2E) in Browser**: All cryptographic operations run exclusively in client browser memory.
  - **Zero Hardcoded Keys**: External dynamic key providers with mandatory missing-key exception throwing.
  - **Value-Level JSON Encryption**: Encrypts property values while leaving object keys intact for database upserts/queries.
  - **Strict Field Whitelist (`fields?: string[]`)**: Omitted fields (`id`, `uuid`, `tenantId`) remain plaintext for SQL `WHERE` clauses and joins.
  - **SSR Security Guard (`decryptOnSSR: false`)**: Preserves ciphertext during SSR to prevent sensitive data leaks into server logs or HTML payloads.
  - **Cache Pipeline Encryption**: Encrypts before writing to client storage (`LocalStorage`, `IndexedDB`), decrypts after retrieval.
  - **Lazy Page-Level Decryption**: Decrypts only visible rows in `pageData`, keeping `allData` encrypted in memory.
- **Verification**:
  - Test command: `npm run test:unit` (packages/katlux-providers)
  - Unit tests: `packages/katlux-providers/services/EncryptionProvider/*.spec.ts`, `dataProvider.encryption.spec.ts`, `RequestProvider.encryption.spec.ts`.
