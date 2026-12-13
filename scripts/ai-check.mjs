#!/usr/bin/env node
/**
 * scripts/ai-check.mjs
 * Ultra-condensed diagnostic runner for AI pairing sessions and CI.
 * Filters out verbose compiler trees, call-stacks, and banners, returning only
 * concise, actionable TypeScript compiler errors with true, accurate error counts.
 *
 * Verifies all monorepo targets matching CI `typecheck:all`:
 *  - root (vue-tsc)
 *  - @katlux/toolkit (vue-tsc -p packages/katlux-toolkit/tsconfig.json)
 *  - @katlux/providers (tsc -p packages/katlux-providers/tsconfig.json)
 *  - @katlux/mcp-core, @katlux/mcp-helper, @katlux/mcp-workflow
 *  - @katlux/showcase (vue-tsc -p apps/showcase/tsconfig.json)
 *
 * Usage:
 *   node scripts/ai-check.mjs              # Run full monorepo typecheck + eslint
 *   node scripts/ai-check.mjs --quick      # Run root only
 *   node scripts/ai-check.mjs --toolkit    # Run @katlux/toolkit only
 *   node scripts/ai-check.mjs --providers  # Run @katlux/providers only
 *   node scripts/ai-check.mjs --mcp        # Run @katlux/mcp only
 *   node scripts/ai-check.mjs --showcase   # Run @katlux/showcase only
 *   node scripts/ai-check.mjs --lint       # Run eslint only
 */

import { spawn, execSync } from 'node:child_process'
import { existsSync } from 'node:fs'

const rawArgs = process.argv.slice(2)
const isWindows = process.platform === 'win32'
const binExt = isWindows ? '.cmd' : ''

function resolveBin(cmd) {
  const localBin = `./node_modules/.bin/${cmd}${binExt}`
  return existsSync(localBin) ? localBin : cmd
}

function runTypecheck(name, cmd, args) {
  return new Promise((resolve) => {
    const execCmd = resolveBin(cmd)
    const proc = spawn(execCmd, args, {
      stdio: ['ignore', 'pipe', 'pipe'],
      shell: isWindows
    })

    let stdout = ''
    let stderr = ''
    proc.stdout.on('data', (d) => { stdout += d.toString() })
    proc.stderr.on('data', (d) => { stderr += d.toString() })

    proc.on('close', (code) => {
      if (code === 0) {
        resolve({ name, code: 0, totalErrors: 0, displayErrors: [] })
        return
      }

      const lines = (stdout + '\n' + stderr).split('\n')
      const allErrors = lines
        .map(line => line.trim())
        .filter(line => /(?:error\s+TS\d+:|:\s*error\s+TS\d+:)/.test(line) || /error TS\d+:/.test(line))

      const displayErrors = allErrors.slice(0, 15)

      let fallback = []
      if (allErrors.length === 0) {
        fallback = lines.map(l => l.trim()).filter(Boolean).slice(0, 10)
      }

      resolve({
        name,
        code: code || 1,
        totalErrors: allErrors.length,
        displayErrors,
        fallback
      })
    })
  })
}

function ensureNuxtPrepared(dir) {
  if (!existsSync(`${dir}/.nuxt/tsconfig.json`)) {
    execSync(`npx nuxi prepare ${dir}`, { stdio: 'inherit' })
  }
}

async function main() {
  const isQuick = rawArgs.includes('--quick')
  const isToolkitOnly = rawArgs.includes('--toolkit')
  const isProvidersOnly = rawArgs.includes('--providers')
  const isMcpOnly = rawArgs.includes('--mcp')
  const isShowcaseOnly = rawArgs.includes('--showcase')
  const isLintOnly = rawArgs.includes('--lint')

  const tasks = []

  if (isLintOnly) {
    ensureNuxtPrepared('apps/showcase')
    tasks.push({ name: 'eslint', cmd: 'eslint', args: ['.', '--quiet'] })
  } else if (isToolkitOnly) {
    ensureNuxtPrepared('packages/katlux-toolkit')
    tasks.push(
      { name: '@katlux/toolkit', cmd: 'vue-tsc', args: ['--noEmit', '-p', 'packages/katlux-toolkit/tsconfig.json', '--pretty', 'false'] },
      { name: '@katlux/toolkit:test', cmd: 'vue-tsc', args: ['--noEmit', '-p', 'packages/katlux-toolkit/tsconfig.test.json', '--pretty', 'false'] }
    )
  } else if (isProvidersOnly) {
    tasks.push(
      { name: '@katlux/providers', cmd: 'tsc', args: ['-p', 'packages/katlux-providers/tsconfig.json', '--noEmit', '--pretty', 'false'] },
      { name: '@katlux/providers:test', cmd: 'tsc', args: ['-p', 'packages/katlux-providers/tsconfig.test.json', '--noEmit', '--pretty', 'false'] }
    )
  } else if (isMcpOnly) {
    tasks.push(
      { name: '@katlux/mcp-core', cmd: 'tsc', args: ['-p', 'packages/katlux-mcp-core/tsconfig.json', '--noEmit', '--pretty', 'false'] },
      { name: '@katlux/mcp-core:test', cmd: 'tsc', args: ['-p', 'packages/katlux-mcp-core/tsconfig.test.json', '--noEmit', '--pretty', 'false'] },
      { name: '@katlux/mcp-helper', cmd: 'tsc', args: ['-p', 'packages/katlux-mcp-helper/tsconfig.json', '--noEmit', '--pretty', 'false'] },
      { name: '@katlux/mcp-helper:test', cmd: 'tsc', args: ['-p', 'packages/katlux-mcp-helper/tsconfig.test.json', '--noEmit', '--pretty', 'false'] },
      { name: '@katlux/mcp-workflow', cmd: 'tsc', args: ['-p', 'packages/katlux-mcp-workflow/tsconfig.json', '--noEmit', '--pretty', 'false'] },
      { name: '@katlux/mcp-workflow:test', cmd: 'tsc', args: ['-p', 'packages/katlux-mcp-workflow/tsconfig.test.json', '--noEmit', '--pretty', 'false'] }
    )
  } else if (isShowcaseOnly) {
    ensureNuxtPrepared('apps/showcase')
    tasks.push({ name: '@katlux/showcase', cmd: 'vue-tsc', args: ['--noEmit', '-p', 'apps/showcase/tsconfig.json', '--pretty', 'false'] })
  } else if (isQuick) {
    tasks.push({ name: 'root', cmd: 'vue-tsc', args: ['--noEmit', '--pretty', 'false'] })
  } else {
    // Full monorepo check (CI parity)
    ensureNuxtPrepared('packages/katlux-toolkit')
    ensureNuxtPrepared('apps/showcase')
    tasks.push(
      { name: 'root', cmd: 'vue-tsc', args: ['--noEmit', '--pretty', 'false'] },
      { name: '@katlux/toolkit', cmd: 'vue-tsc', args: ['--noEmit', '-p', 'packages/katlux-toolkit/tsconfig.json', '--pretty', 'false'] },
      { name: '@katlux/toolkit:test', cmd: 'vue-tsc', args: ['--noEmit', '-p', 'packages/katlux-toolkit/tsconfig.test.json', '--pretty', 'false'] },
      { name: '@katlux/providers', cmd: 'tsc', args: ['-p', 'packages/katlux-providers/tsconfig.json', '--noEmit', '--pretty', 'false'] },
      { name: '@katlux/providers:test', cmd: 'tsc', args: ['-p', 'packages/katlux-providers/tsconfig.test.json', '--noEmit', '--pretty', 'false'] },
      { name: '@katlux/mcp-core', cmd: 'tsc', args: ['-p', 'packages/katlux-mcp-core/tsconfig.json', '--noEmit', '--pretty', 'false'] },
      { name: '@katlux/mcp-core:test', cmd: 'tsc', args: ['-p', 'packages/katlux-mcp-core/tsconfig.test.json', '--noEmit', '--pretty', 'false'] },
      { name: '@katlux/mcp-helper', cmd: 'tsc', args: ['-p', 'packages/katlux-mcp-helper/tsconfig.json', '--noEmit', '--pretty', 'false'] },
      { name: '@katlux/mcp-helper:test', cmd: 'tsc', args: ['-p', 'packages/katlux-mcp-helper/tsconfig.test.json', '--noEmit', '--pretty', 'false'] },
      { name: '@katlux/mcp-workflow', cmd: 'tsc', args: ['-p', 'packages/katlux-mcp-workflow/tsconfig.json', '--noEmit', '--pretty', 'false'] },
      { name: '@katlux/mcp-workflow:test', cmd: 'tsc', args: ['-p', 'packages/katlux-mcp-workflow/tsconfig.test.json', '--pretty', 'false'] },
      { name: '@katlux/showcase', cmd: 'vue-tsc', args: ['--noEmit', '-p', 'apps/showcase/tsconfig.json', '--pretty', 'false'] },
      { name: 'eslint', cmd: 'eslint', args: ['.', '--quiet'] }
    )
  }

  let hasFailures = false

  for (const t of tasks) {
    const res = await runTypecheck(t.name, t.cmd, t.args)
    if (res.code !== 0) {
      hasFailures = true
      if (res.totalErrors > 0) {
        console.log(`✖ [${res.name}] Found ${res.totalErrors} error(s) (displaying first ${res.displayErrors.length}):`)
        res.displayErrors.forEach(err => console.log(`  - ${err}`))
      } else {
        console.log(`✖ [${res.name}] Typecheck failed with exit code ${res.code}:`)
        res.fallback.forEach(line => console.log(`  ${line}`))
      }
      // Fail fast on first failing target
      process.exit(res.code)
    }
  }

  if (!hasFailures) {
    const scopeLabel = tasks.length > 1 ? `all ${tasks.length} monorepo targets` : tasks[0].name
    console.log(`✔ Typecheck passed across ${scopeLabel} (0 errors)`)
    process.exit(0)
  }
}

main().catch((err) => {
  console.error('ai-check execution error:', err)
  process.exit(1)
})
