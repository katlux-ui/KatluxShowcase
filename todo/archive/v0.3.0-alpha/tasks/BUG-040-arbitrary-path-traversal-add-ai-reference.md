# [BUG-040] Arbitrary Path Traversal in `add-ai-reference` Tool via Unsanitized Remote JSON

- **Status**: `[x] CLOSED`
- **Priority**: `P1 (Critical / Security / Supply Chain)`
- **Target Milestone**: `v0.3.0-alpha`
- **Component / Package**: `@katlux/toolkit` / `bin/add-ai-reference.mjs`
- **Related Files**: `packages/katlux-toolkit/bin/add-ai-reference.mjs:23, 100-104`
- **Assignee**: Unassigned

---

## Description

The CLI helper script `bin/add-ai-reference.mjs` fetches skill references from an external endpoint configured via the environment variable `KATLUX_REF_URL`:
```js
const manifest = await fetch(refUrl).then(r => r.json())
for (const [relPath, content] of Object.entries(manifest.files)) {
    const target = path.join(skillsDir, relPath)
    fs.writeFileSync(target, content, 'utf-8')
}
```

### Threat Model:
1. `relPath` keys from the remote JSON object are joined with `path.join(skillsDir, relPath)` without verifying that the resolved path remains strictly within `skillsDir`.
2. There is no check for directory traversal sequences (`..`) or absolute paths.
3. If the remote endpoint is compromised, intercepted via MITM, or pointing to an attacker-controlled URL in a CI/CD build matrix, malicious keys such as:
   `../../.npmrc`
   `../../.git/hooks/pre-commit`
   `../../package.json`
   can overwrite arbitrary files in the developer's repository or build machine.

---

## Acceptance Criteria

1. **Path Traversal Sanitization**:
   - Every file path in the downloaded payload must be strictly normalized and verified to reside inside `skillsDir`:
     ```js
     const resolved = path.resolve(skillsDir, relPath)
     if (!resolved.startsWith(skillsDir + path.sep)) {
         throw new Error(`[Security] Path traversal attempt detected: ${relPath}`)
     }
     ```
   - Reject any path containing `..`, null bytes, or leading separators.
2. **HTTPS & Domain Enforcement**:
   - Disallow insecure `http://` URLs for `KATLUX_REF_URL` in non-development environments.
3. **Automated Unit Tests**:
   - Add a unit test verifying that manifests containing traversal paths like `../../malicious.txt` throw a security violation and halt execution without writing outside `skillsDir`.

---

## Resolution

- Completely eliminated remote URL skill pulling (`KATLUX_REF_URL`, `--remote`, and remote `fetch`) from the codebase.
- Skills are now exclusively synchronized offline from locally packaged skills in `dist/skills`.
- Removed the deprecated `bin/add-ai-reference.mjs` wrapper and `katlux-add-ref` binary/alias entirely.
- By eliminating remote URL downloading and external JSON parsing, remote arbitrary file overwrite and path traversal attack vectors are permanently obsoleted.

