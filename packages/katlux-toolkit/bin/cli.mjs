#!/usr/bin/env node
/**
 * @katlux/toolkit CLI Dispatcher
 *
 * Supported commands:
 *   npx @katlux/toolkit@alpha create-preset <preset-name> [--base=<base>]
 *   npx @katlux/toolkit@alpha katlux-ai-init [options]
 *   npx @katlux/toolkit@alpha tokens [--report]
 *   npx @katlux/toolkit@alpha mcp [args...]
 */

import { spawn } from 'child_process'
import { resolve, dirname } from 'path'
import { fileURLToPath } from 'url'
import { buildMcpArgs, resolvePackageVersions } from './ai-init.mjs'

const __dirname = dirname(fileURLToPath(import.meta.url))

const RESET = '\x1b[0m'
const CYAN = '\x1b[36m'
const BOLD = '\x1b[1m'
const RED = '\x1b[31m'

export function printHelp() {
	console.log(`
${BOLD}Katlux Toolkit CLI${RESET}

${BOLD}Usage:${RESET}
  npx @katlux/toolkit@alpha <command> [options]

${BOLD}Commands:${RESET}
  ${CYAN}create-preset <name> [--base=<base>]${RESET}
      Scaffold a new custom preset (e.g. "cyber-brand --base=modern").
      Any preset can be token-only. Base presets leverage cascading inheritance without copying files.

  ${CYAN}katlux-ai-init [options]${RESET}
      Initialize Katlux AI skills, context (AGENTS.md), and configure MCP server.
      Flags: --cursor, --vscode, --continue, --cline, --local, --all, --scripts, --dry-run, --force.

  ${CYAN}tokens [--report] [-w <week>] [-p <page>]${RESET}
      Analyze AI conversation token usage, week-by-week trends, and session logs.

  ${CYAN}mcp${RESET}
      Start the Katlux Model Context Protocol (MCP) server over stdio for AI coding assistants.
      Co-installs and pins @katlux/mcp-core, @katlux/mcp-helper, and @katlux/mcp-workflow.

${BOLD}Examples:${RESET}
  npx @katlux/toolkit@alpha katlux-ai-init --all
  npx @katlux/toolkit@alpha katlux-ai-init --cursor
  npx @katlux/toolkit@alpha tokens --report
  npx @katlux/toolkit@alpha create-preset cyber-brand --base=modern
  npx @katlux/toolkit@alpha mcp
`)
}

/**
 * Resolves the pinned MCP command and arguments for spawning npx.
 */
export function resolveMcpCommand(projectRoot = process.cwd(), extraArgs = [], platform = process.platform) {
	const { mcpVersion, mcpHelperVersion, mcpWorkflowVersion } = resolvePackageVersions(projectRoot)
	const isWindows = platform === 'win32'
	const npxCmd = isWindows ? 'npx.cmd' : 'npx'
	return {
		command: npxCmd,
		args: [...buildMcpArgs({ mcpVersion, mcpHelperVersion, mcpWorkflowVersion }), ...extraArgs],
		shell: isWindows,
		mcpVersion,
		mcpHelperVersion,
		mcpWorkflowVersion
	}
}

/**
 * Main dispatcher logic
 */
export function runCli(argv = process.argv.slice(2), options = {}) {
	const command = argv[0]
	const spawnFn = options.spawnFn || spawn
	const platform = options.platform || process.platform

	if (!command || command === '--help' || command === '-h' || command === 'help') {
		printHelp()
		return { status: 'help' }
	}

	let scriptPath = null
	let forwardedArgs = []

	if (command === 'create-preset') {
		scriptPath = resolve(__dirname, 'create-preset.mjs')
		forwardedArgs = argv.slice(1)
	} else if (command === 'katlux-ai-init' || command === 'ai-init') {
		scriptPath = resolve(__dirname, 'ai-init.mjs')
		forwardedArgs = argv.slice(1)
	} else if (command === 'tokens' || command === 'ai-tokens') {
		scriptPath = resolve(__dirname, 'ai-tokens.mjs')
		forwardedArgs = argv.slice(1)
	} else if (command === 'mcp') {
		const { command: npxCmd, args: mcpArgs, shell, mcpVersion } = resolveMcpCommand(process.cwd(), argv.slice(1), platform)
		const child = spawnFn(npxCmd, mcpArgs, { stdio: 'inherit', shell })
		child.on('exit', (code) => process.exit(code ?? 0))
		return { status: 'spawned', child, command: npxCmd, args: mcpArgs, shell, mcpVersion }
	} else {
		console.log(`${RED}${BOLD}[katlux] ✖${RESET} Unknown command: "${command}"`)
		printHelp()
		process.exit(1)
	}

	if (scriptPath) {
		const child = spawnFn(process.execPath, [scriptPath, ...forwardedArgs], {
			stdio: 'inherit',
		})

		child.on('exit', (code) => {
			process.exit(code ?? 0)
		})
		return { status: 'spawned', child, scriptPath, args: forwardedArgs }
	}
}

// Execute directly if run as CLI script
const isMain = process.argv[1] && (
	process.argv[1].endsWith('cli.mjs') ||
	process.argv[1].endsWith('katlux') ||
	process.argv[1].endsWith('katlux-toolkit') ||
	process.argv[1].endsWith('toolkit')
)

if (isMain) {
	runCli()
}
