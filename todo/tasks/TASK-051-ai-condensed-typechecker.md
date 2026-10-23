# [TASK-051] AI-Condensed Typechecker & Diagnostic Script (`npm run ai:check`) for Monorepo & Katlux Ecosystem

- **Status**: `[ ] TODO`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.3.0-alpha`
- **Component / Package**: `@katlux/toolkit`, `@katlux/mcp`, `apps/showcase`
- **Assignee**: Unassigned

---

## 1. Description

Standard CLI typecheckers (`vue-tsc`, `tsc`, `nuxi typecheck`) dump thousands of tokens of ASCII borders, Vite compilation banners, file trees, and 40-line Node.js runtime call-stacks into terminal output. In multi-turn AI pairing sessions, a single failed check can waste **2,500 to 5,000 tokens** per turn, rapidly bloating context windows and causing agent attention drift.

Introduce an ultra-compact diagnostic runner (`npm run ai:check`):
1. **In the Katlux Monorepo**: Add `scripts/ai-check.mjs` and the `"ai:check"` script to the root `package.json`.
2. **Across Downstream Katlux Ecosystem Apps**: Integrate `ai:check` automatically via the Katlux CLI (`@katlux/toolkit/cli`), preset starters, and Nuxt module scaffolding so every app built with Katlux inherits AI token efficiency out of the box.
3. **Agent Rules Synchronization**: Update `.agents/rules/rules.md` instructing AI agents to run `npm run ai:check` for type verification.

---

## 2. Technical Architecture & Output Comparison

### 2.1 The Runner Script (`scripts/ai-check.mjs`)
A lightweight, zero-dependency Node.js runner that executes TypeScript verification (`vue-tsc` or `tsc`), intercepts the output, filters non-essential lines, and returns clean, actionable compiler errors:

```javascript
// scripts/ai-check.mjs
import { spawn } from 'node:child_process'

const isVue = process.argv.includes('--vue')
const cmd = isVue ? 'vue-tsc' : 'tsc'
const args = ['--noEmit', '--pretty', 'false']

const proc = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'], shell: true })

let stdout = ''
let stderr = ''

proc.stdout.on('data', (d) => { stdout += d.toString() })
proc.stderr.on('data', (d) => { stderr += d.toString() })

proc.on('close', (code) => {
  if (code === 0) {
    console.log('✔ Typecheck passed (0 errors)')
    process.exit(0)
  }

  // Filter only actionable TypeScript error lines
  const lines = (stdout + '\n' + stderr).split('\n')
  const errors = lines
    .map(line => line.trim())
    .filter(line => /error TS\d+:/.test(line))
    .slice(0, 15) // Limit to top 15 errors to keep tokens tiny

  if (errors.length > 0) {
    console.log(`Found ${errors.length} error(s):`)
    errors.forEach(err => console.log(err))
  } else {
    // Fallback if exit code non-zero but pattern didn't match
    console.log(lines.slice(0, 10).join('\n'))
  }

  process.exit(code || 1)
})
```

---

### 2.2 Output Comparison

#### ❌ Standard Typecheck Terminal Output (~3,200 tokens):
```
> nuxt typecheck
ℹ Generating Nuxt types...
ℹ Building client and server...
[Vite:rollup] ...
  node_modules/@vue/reactivity/dist/reactivity.d.ts:24:12 - error TS2304: ...
  <30 lines of source code snippets with ^^^^ arrows>
  at Object.compile (/home/cagatay/Desktop/.../node_modules/typescript/lib/tsc.js:98721:14)
  at Object.createProgram (/home/cagatay/Desktop/.../node_modules/typescript/lib/tsc.js:98700:10)
  at runCommand (/home/cagatay/Desktop/.../node_modules/typescript/lib/tsc.js:98600:15)
  ...
```

#### ✅ `npm run ai:check` (~25 tokens):
```
Found 1 error(s):
apps/showcase/pages/invoices.vue(42,15): error TS2322: Type 'string' is not assignable to type 'TInvoiceStatus'.
```

**Token Savings**: **99% drop** per verification cycle!

---

## 3. Katlux Ecosystem Distribution

To ensure any project using Katlux gets this capability automatically:

1. **Preset Scaffolding (`@katlux/toolkit/cli: create-preset`)**:
   - Update `createPreset` engine to inject `"ai:check": "node scripts/ai-check.mjs"` (or direct concise pipeline) into generated or target project `package.json`.
2. **Nuxt Module Companion (`@katlux/toolkit: syncAiReference`)**:
   - When `@katlux/toolkit` synchronizes `.agents/` rules, it checks if `package.json` contains `ai:check` and suggests or injects the condensed runner.
3. **Agent Rules Standard (`.agents/rules/rules.md`)**:
   - Add rule:
     > **AI-Condensed Diagnostics**:
     > Always use `npm run ai:check` (or `npx -y vue-tsc --noEmit --pretty false | grep -E 'error TS'`) to verify TypeScript compilations. NEVER run raw verbose typechecks that dump thousands of terminal tokens into conversation history.

---

## 4. Implementation Steps

1. **Implement Runner Script in Monorepo**:
   - Create `scripts/ai-check.mjs`.
   - Add `"ai:check": "node scripts/ai-check.mjs"` to root `package.json`.
2. **Integrate into Katlux Ecosystem CLI**:
   - In `packages/katlux-toolkit/bin/create-preset.mjs` / `packages/katlux-toolkit/src/module.ts`:
     - Provide or reference `ai:check` script generation for downstream projects.
3. **Update Agent Rules**:
   - Add the AI-Condensed Diagnostics section to `.agents/rules/rules.md`.
4. **Verification**:
   - Run `npm run ai:check` locally in `KatluxShowcase` and verify exit codes and compact output formatting.

---

## 5. Acceptance Criteria

- [ ] `scripts/ai-check.mjs` implemented and added to root `package.json`.
- [ ] Returns `✔ Typecheck passed (0 errors)` in under 10 tokens on success.
- [ ] Returns only concise `file(line,col): error TSXXXX:` lines on failure (capped at top 15).
- [ ] Preserves non-zero exit code on errors so CI/CD and AI tools detect failure correctly.
- [ ] Ecosystem CLI / starters updated to include `ai:check`.
- [ ] Documented in `.agents/rules/rules.md`.
