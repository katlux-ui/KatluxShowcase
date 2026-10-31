# [BUG-043] Client Providers: Viewport-Driven Decryption & Large-Dataset Virtual Scroll vs. Unpaged Mode Conflict

- **Status**: `[x] CLOSED (Resolved via Documentation & Developer Discretion)`
- **Priority**: `P2 (High / Architecture & Performance)`
- **Target Milestone**: `v0.3.0-alpha`
- **Component / Package**: `@katlux/providers` / `CFlatClientDataProvider.ts`, `CTreeClientDataProvider.ts`, `ADataProvider.ts`
- **Related Files**: `packages/katlux-providers/services/DataProvider/CFlatClientDataProvider.ts`, `packages/katlux-providers/services/DataProvider/ADataProvider.ts`, `.agents/skills/katlux-providers/providers/CFlatClientDataProvider.md`, `.agents/skills/katlux-providers/providers/ADataProvider.md`
- **Assignee**: Çağatay Toprak

---

## Resolution Summary

Following architectural evaluation, this issue has been resolved by **documenting the intended design and leaving `pageSize` configuration to developer discretion**:

1. **`pageSize <= 0` Decryption is by Design**:
   - Setting `pageSize <= 0` explicitly instructs the provider: *"There is no pagination; the active page is the entire dataset."*
   - Because `pageData === _rowMap` in unpaged mode, decrypting all items on that page is the expected behavior so downstream consumers (charts, aggregators, table exports) receive plaintext data.

2. **Developer Discretion on `pageSize`**:
   - The developer decides the appropriate `pageSize` based on dataset volume.
   - For large datasets (e.g. 5,000–100,000 records), attempting to load and render all items with `pageSize <= 0` freezes the browser DOM and memory **regardless of encryption**. Developers must configure a discrete `pageSize` (e.g. 20, 50, 100) or virtual scrolling.
   - For small/medium datasets or export operations, `pageSize <= 0` is valid and supported.

3. **Documentation & MCP Manifests Updated**:
   - Added explicit `pageSize` and unpaged mode (`pageSize <= 0`) guidelines in [CFlatClientDataProvider.md](file:///home/cagatay/Desktop/projects/KatluxShowcase/.agents/skills/katlux-providers/providers/CFlatClientDataProvider.md).
   - Added developer sizing advice to constructor options in [ADataProvider.md](file:///home/cagatay/Desktop/projects/KatluxShowcase/.agents/skills/katlux-providers/providers/ADataProvider.md).
   - Updated `@katlux/mcp` manifest generator [buildManifests.mjs](file:///home/cagatay/Desktop/projects/KatluxShowcase/packages/katlux-mcp/scripts/buildManifests.mjs) and [providers.manifest.json](file:///home/cagatay/Desktop/projects/KatluxShowcase/packages/katlux-mcp/src/data/providers.manifest.json) to catalog `ADataProvider` and document `pageSize` unpaged mode semantics and sizing discretion for AI agent tooling (`katlux_query`, `katlux_get_provider`).
