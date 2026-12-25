import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { existsSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs'
import { resolve } from 'node:path'
import {
	stripJsonComments,
	updateMcpConfig,
	updateVsCodeSettings,
	updateCursorIgnore,
	scaffoldAgentFiles,
	buildKatluxLocalCheatCard,
	buildContinueMcpYaml,
	buildMcpArgs,
	scaffoldLocalAiRules,
	injectPackageScript,
	syncSkills,
	resolvePackageVersions,
	runAiInit
} from '../../packages/katlux-toolkit/bin/ai-init.mjs'
import { estimateTokens } from '../../packages/katlux-toolkit/bin/ai-tokens/formatAndDates.mjs'
import { resolveMcpCommand } from '../../packages/katlux-toolkit/bin/cli.mjs'
import katluxToolkitModule, { syncAiReference } from '../../packages/katlux-toolkit/src/module'

describe('Katlux AI Assistant & MCP Initializer (BUG-023)', () => {
	const tempDir = resolve(__dirname, '../.tmp-ai-init')

	beforeEach(() => {
		if (existsSync(tempDir)) {
			rmSync(tempDir, { recursive: true, force: true })
		}
		mkdirSync(tempDir, { recursive: true })
	})

	afterEach(() => {
		if (existsSync(tempDir)) {
			rmSync(tempDir, { recursive: true, force: true })
		}
	})

	describe('stripJsonComments', () => {
		it('strips single-line and multi-line comments while preserving URLs in strings', () => {
			const jsonc = `{
				// Leading comment
				"url": "https://example.com/api", /* inline comment */
				"name": "katlux",
				/* Multi-line
				   comment */
				"enabled": true,
			}`
			const cleaned = stripJsonComments(jsonc)
			const parsed = JSON.parse(cleaned)

			expect(parsed.url).toBe('https://example.com/api')
			expect(parsed.name).toBe('katlux')
			expect(parsed.enabled).toBe(true)
		})
	})

	describe('updateMcpConfig', () => {
		it('correctly configures VS Code MCP using root "servers" and "type": "stdio"', () => {
			const vscodePath = resolve(tempDir, '.vscode/mcp.json')
			mkdirSync(resolve(tempDir, '.vscode'), { recursive: true })
			writeFileSync(vscodePath, JSON.stringify({
				servers: {
					existingServer: {
						type: 'stdio',
						command: 'node',
						args: ['existing.js']
					}
				}
			}, null, 2))

			const res = updateMcpConfig({
				filePath: vscodePath,
				targetType: 'vscode',
				mcpVersion: '0.1.0-alpha.24',
				isMonorepo: false,
				dryRun: false
			})

			expect(res.status).toBe('success')
			const onDisk = JSON.parse(readFileSync(vscodePath, 'utf-8'))
			expect(onDisk.servers).toBeDefined()
			expect(onDisk.servers.existingServer).toBeDefined()
			expect(onDisk.servers.katlux).toEqual({
				type: 'stdio',
				command: 'npx',
				args: [
					'-y',
					'-p', '@katlux/mcp-core@0.1.0-alpha.24',
					'-p', '@katlux/mcp-helper@0.1.0-alpha.24',
					'-p', '@katlux/mcp-workflow@0.1.0-alpha.24',
					'katlux-mcp-core',
					'--plugin', '@katlux/mcp-helper',
					'--plugin', '@katlux/mcp-workflow'
				]
			})
			expect(onDisk.mcpServers).toBeUndefined()
		})

		it('aligns resolved mcpVersion across @katlux/toolkit, @katlux/mcp-core, @katlux/mcp-helper, and @katlux/mcp-workflow', () => {
			const toolkitPkg = JSON.parse(readFileSync(resolve(__dirname, '../../packages/katlux-toolkit/package.json'), 'utf-8'))
			const corePkg = JSON.parse(readFileSync(resolve(__dirname, '../../packages/katlux-mcp-core/package.json'), 'utf-8'))
			const helperPkg = JSON.parse(readFileSync(resolve(__dirname, '../../packages/katlux-mcp-helper/package.json'), 'utf-8'))
			const workflowPkg = JSON.parse(readFileSync(resolve(__dirname, '../../packages/katlux-mcp-workflow/package.json'), 'utf-8'))

			const { mcpVersion, mcpHelperVersion, mcpWorkflowVersion } = resolvePackageVersions(tempDir)
			expect(mcpVersion).toBe(corePkg.version)
			expect(mcpHelperVersion).toBe(helperPkg.version)
			expect(mcpWorkflowVersion).toBe(workflowPkg.version)
			expect(toolkitPkg.katlux?.mcpVersion).toBe(corePkg.version)
			expect(helperPkg.version).toBe(corePkg.version)
			expect(workflowPkg.version).toBe(corePkg.version)

			const agentsPath = resolve(tempDir, '.agents/mcp_config.json')
			const res = updateMcpConfig({
				filePath: agentsPath,
				targetType: 'agents',
				mcpVersion,
				mcpHelperVersion,
				mcpWorkflowVersion,
				isMonorepo: false,
				dryRun: false
			})
			expect(res.status).toBe('success')
			const onDisk = JSON.parse(readFileSync(agentsPath, 'utf-8'))
			expect(onDisk.mcpServers.katlux.args).toEqual([
				'-y',
				'-p', `@katlux/mcp-core@${corePkg.version}`,
				'-p', `@katlux/mcp-helper@${helperPkg.version}`,
				'-p', `@katlux/mcp-workflow@${workflowPkg.version}`,
				'katlux-mcp-core',
				'--plugin', '@katlux/mcp-helper',
				'--plugin', '@katlux/mcp-workflow'
			])
		})

		it('correctly configures Cursor & Antigravity MCP using root "mcpServers"', () => {
			const cursorPath = resolve(tempDir, '.cursor/mcp.json')
			mkdirSync(resolve(tempDir, '.cursor'), { recursive: true })
			writeFileSync(cursorPath, JSON.stringify({
				mcpServers: {
					github: { command: 'docker', args: ['run', 'github-mcp'] }
				}
			}, null, 2))

			const res = updateMcpConfig({
				filePath: cursorPath,
				targetType: 'cursor',
				mcpVersion: '0.1.0-alpha.24',
				isMonorepo: false,
				dryRun: false
			})

			expect(res.status).toBe('success')
			const onDisk = JSON.parse(readFileSync(cursorPath, 'utf-8'))
			expect(onDisk.mcpServers).toBeDefined()
			expect(onDisk.mcpServers.github).toBeDefined()
			expect(onDisk.mcpServers.katlux).toEqual({
				command: 'npx',
				args: [
					'-y',
					'-p', '@katlux/mcp-core@0.1.0-alpha.24',
					'-p', '@katlux/mcp-helper@0.1.0-alpha.24',
					'-p', '@katlux/mcp-workflow@0.1.0-alpha.24',
					'katlux-mcp-core',
					'--plugin', '@katlux/mcp-helper',
					'--plugin', '@katlux/mcp-workflow'
				]
			})
			expect(onDisk.servers).toBeUndefined()
		})

		it('wires explicit monorepo plugin paths when isMonorepo is true and never leaves npx plugins unpinned', () => {
			const monorepoAgentsPath = resolve(tempDir, '.agents/mcp_config.json')
			const monorepoRes = updateMcpConfig({
				filePath: monorepoAgentsPath,
				targetType: 'agents',
				mcpVersion: '0.1.0-alpha.28',
				isMonorepo: true,
				dryRun: false
			})
			expect(monorepoRes.status).toBe('success')
			const monorepoOnDisk = JSON.parse(readFileSync(monorepoAgentsPath, 'utf-8'))
			expect(monorepoOnDisk.mcpServers.katlux).toEqual({
				command: 'node',
				args: [
					'packages/katlux-mcp-core/bin/katlux-mcp-core.mjs',
					'--plugin', './packages/katlux-mcp-helper',
					'--plugin', './packages/katlux-mcp-workflow'
				]
			})

			const npmArgs = buildMcpArgs({ mcpVersion: '0.4.0-rc.1', isMonorepo: false })
			expect(npmArgs).toContain(`@katlux/mcp-core@0.4.0-rc.1`)
			expect(npmArgs).toContain(`@katlux/mcp-helper@0.4.0-rc.1`)
			expect(npmArgs).toContain(`@katlux/mcp-workflow@0.4.0-rc.1`)
			expect(npmArgs.join(' ')).not.toContain('@alpha')
			expect(npmArgs.join(' ')).not.toContain('@latest')
		})

		it('correctly configures VS Code settings (.vscode/settings.json) for MCP autostart, discovery, and node_modules exclusions', () => {
			const settingsPath = resolve(tempDir, '.vscode/settings.json')
			mkdirSync(resolve(tempDir, '.vscode'), { recursive: true })
			writeFileSync(settingsPath, JSON.stringify({
				'editor.tabSize': 2,
				'search.exclude': {
					'**/dist': true
				},
				'files.exclude': {
					'**/.git': true
				}
			}, null, 2))

			const res = updateVsCodeSettings({
				filePath: settingsPath,
				dryRun: false
			})

			expect(res.status).toBe('success')
			const onDisk = JSON.parse(readFileSync(settingsPath, 'utf-8'))
			expect(onDisk['editor.tabSize']).toBe(2)
			expect(onDisk['chat.mcp.autostart']).toBe('newAndOutdated')
			expect(onDisk['chat.mcp.discovery.enabled']).toBe(true)
			expect(onDisk['search.exclude']).toEqual({
				'**/dist': true,
				'**/node_modules': true
			})
			expect(onDisk['files.exclude']).toEqual({
				'**/.git': true,
				'**/node_modules': true
			})
			expect(onDisk['files.watcherExclude']).toEqual({
				'**/node_modules/**': true
			})
		})

		it('creates and non-destructively updates .cursorignore excluding node_modules', () => {
			const cursorIgnorePath = resolve(tempDir, '.cursorignore')

			// 1. Dry run does not write
			const dryRes = updateCursorIgnore({ filePath: cursorIgnorePath, dryRun: true })
			expect(dryRes.status).toBe('success')
			expect(dryRes.changed).toBe(true)
			expect(existsSync(cursorIgnorePath)).toBe(false)

			// 2. Preserves existing entries when appending
			writeFileSync(cursorIgnorePath, '.env\ndist/\n', 'utf-8')
			const res = updateCursorIgnore({ filePath: cursorIgnorePath, dryRun: false })
			expect(res.status).toBe('success')
			expect(res.changed).toBe(true)
			expect(res.added).toEqual(['node_modules/', '**/node_modules/'])

			const content = readFileSync(cursorIgnorePath, 'utf-8')
			expect(content).toContain('.env')
			expect(content).toContain('dist/')
			expect(content).toContain('node_modules/')
			expect(content).toContain('**/node_modules/')

			// 3. Idempotent when already present
			const res2 = updateCursorIgnore({ filePath: cursorIgnorePath, dryRun: false })
			expect(res2.changed).toBe(false)
			expect(res2.added).toEqual([])
			expect(readFileSync(cursorIgnorePath, 'utf-8')).toBe(content)
		})

		it('safely merges with JSONC files containing comments without data loss', () => {
			const filePath = resolve(tempDir, '.agents/mcp_config.json')
			mkdirSync(resolve(tempDir, '.agents'), { recursive: true })
			writeFileSync(filePath, `{
				// Developer custom comments
				"mcpServers": {
					"custom-local": {
						"command": "node",
						"args": ["server.js"],
					},
				},
			}`)

			const res = updateMcpConfig({
				filePath,
				targetType: 'agents',
				mcpVersion: '0.1.0-alpha.24',
				isMonorepo: false,
				dryRun: false
			})

			expect(res.status).toBe('success')
			const onDisk = JSON.parse(readFileSync(filePath, 'utf-8'))
			expect(onDisk.mcpServers['custom-local']).toBeDefined()
			expect(onDisk.mcpServers.katlux).toBeDefined()
		})

		it('aborts and never overwrites unparseable corrupt files', () => {
			const filePath = resolve(tempDir, '.vscode/mcp.json')
			mkdirSync(resolve(tempDir, '.vscode'), { recursive: true })
			const corruptContent = `<<< corrupted invalid json contents >>>`
			writeFileSync(filePath, corruptContent)

			const res = updateMcpConfig({
				filePath,
				targetType: 'vscode',
				mcpVersion: '0.1.0-alpha.24',
				dryRun: false
			})

			expect(res.status).toBe('parse_error')
			expect(readFileSync(filePath, 'utf-8')).toBe(corruptContent)
		})

		it('does not write file when dryRun is true', () => {
			const filePath = resolve(tempDir, '.cursor/mcp.json')
			const res = updateMcpConfig({
				filePath,
				targetType: 'cursor',
				mcpVersion: '0.1.0-alpha.24',
				dryRun: true
			})

			expect(res.status).toBe('success')
			expect(existsSync(filePath)).toBe(false)
		})
	})

	describe('scaffoldAgentFiles & injectPackageScript', () => {
		it('creates AGENTS.md and rules.md with explicit node_modules prohibition only when missing', () => {
			const res1 = scaffoldAgentFiles({ projectRoot: tempDir, dryRun: false })
			expect(res1.created).toContain('AGENTS.md')
			expect(res1.created).toContain('CLAUDE.md')
			expect(res1.created).toContain('.agents/rules/rules.md')

			const agentsMd = readFileSync(resolve(tempDir, 'AGENTS.md'), 'utf-8')
			expect(agentsMd).toContain('node_modules')
			expect(agentsMd).toMatch(/NEVER read, list, search, or inspect/i)
			expect(agentsMd).toContain('Turn & Prompt-Cache Optimization')
			expect(agentsMd).toContain('Mandatory Verification Before Closing Tasks')
			expect(agentsMd).not.toContain('ai:check')
			expect(agentsMd).not.toContain('ai:test')

			const claudeMd = readFileSync(resolve(tempDir, 'CLAUDE.md'), 'utf-8')
			expect(claudeMd.trim()).toBe('@AGENTS.md')

			const rulesMd = readFileSync(resolve(tempDir, '.agents/rules/rules.md'), 'utf-8')
			expect(rulesMd).toContain('node_modules')
			expect(rulesMd).toMatch(/NEVER read, list, search, or inspect/i)
			expect(rulesMd).toContain('Turn & Prompt-Cache Optimization')
			expect(rulesMd).not.toContain('ai:check')
			expect(rulesMd).not.toContain('ai:test')

			const res2 = scaffoldAgentFiles({ projectRoot: tempDir, dryRun: false })
			expect(res2.skipped).toContain('AGENTS.md')
			expect(res2.skipped).toContain('CLAUDE.md')
			expect(res2.skipped).toContain('.agents/rules/rules.md')
			expect(res2.created.length).toBe(0)
		})

		it('scaffolds node_modules prohibition rules and IDE AI exclusions end-to-end with --all', async () => {
			const exitCode = await runAiInit({
				projectRoot: tempDir,
				args: ['--all']
			})
			expect(exitCode).toBe(0)

			expect(readFileSync(resolve(tempDir, 'AGENTS.md'), 'utf-8')).toContain('node_modules')
			expect(readFileSync(resolve(tempDir, '.agents/rules/rules.md'), 'utf-8')).toContain('node_modules')

			const cursorIgnore = readFileSync(resolve(tempDir, '.cursorignore'), 'utf-8')
			expect(cursorIgnore).toContain('node_modules/')
			expect(cursorIgnore).toContain('**/node_modules/')

			const vscodeSettings = JSON.parse(readFileSync(resolve(tempDir, '.vscode/settings.json'), 'utf-8'))
			expect(vscodeSettings['search.exclude']?.['**/node_modules']).toBe(true)
			expect(vscodeSettings['files.exclude']?.['**/node_modules']).toBe(true)
			expect(vscodeSettings['files.watcherExclude']?.['**/node_modules/**']).toBe(true)
			expect(existsSync(resolve(tempDir, '.continuerules'))).toBe(true)
			expect(existsSync(resolve(tempDir, '.continue/mcpServers/katlux.yaml'))).toBe(true)
			expect(existsSync(resolve(tempDir, '.clinerules'))).toBe(true)
			expect(existsSync(resolve(tempDir, '.github/copilot-instructions.md'))).toBe(true)
		})

		it('injects ai:check script into package.json preserving formatting', () => {
			const pkgPath = resolve(tempDir, 'package.json')
			writeFileSync(pkgPath, JSON.stringify({ name: 'my-app', scripts: { dev: 'nuxt dev' } }, null, 2))

			const res = injectPackageScript({ projectRoot: tempDir, dryRun: false })
			expect(res.status).toBe('injected')

			const pkg = JSON.parse(readFileSync(pkgPath, 'utf-8'))
			expect(pkg.scripts['ai:check']).toBe('vue-tsc --noEmit --pretty false')

			const res2 = injectPackageScript({ projectRoot: tempDir, dryRun: false })
			expect(res2.status).toBe('already_exists')
			expect(pkg.scripts['tasks']).toBeUndefined()
		})

		it('skips injecting ai:check when a standard check script already exists and ignores placeholder test script', () => {
			const pkgPath = resolve(tempDir, 'package.json')
			writeFileSync(
				pkgPath,
				JSON.stringify({
					name: 'existing-scripts-app',
					scripts: {
						dev: 'nuxt dev',
						typecheck: 'vue-tsc --noEmit',
						test: 'echo "Error: no test specified" && exit 1'
					}
				}, null, 2)
			)

			const res = injectPackageScript({ projectRoot: tempDir, dryRun: false })
			expect(res.status).toBe('covered_by_existing')
			expect(res.detectedCheckScripts).toEqual(['typecheck'])
			expect(res.detectedTestScripts).toEqual([])

			const pkg = JSON.parse(readFileSync(pkgPath, 'utf-8'))
			expect(pkg.scripts['ai:check']).toBeUndefined()
		})

		it('injects tasks script when @katlux/mcp-workflow is declared without overwriting existing tasks script', () => {
			const pkgPath = resolve(tempDir, 'package.json')
			writeFileSync(
				pkgPath,
				JSON.stringify({
					name: 'workflow-app',
					scripts: { dev: 'nuxt dev' },
					devDependencies: { '@katlux/mcp-workflow': '^0.1.0-alpha.30' }
				}, null, 2)
			)

			const res = injectPackageScript({ projectRoot: tempDir, dryRun: false })
			expect(res.status).toBe('injected')
			expect(res.tasks?.status).toBe('injected')

			const pkg = JSON.parse(readFileSync(pkgPath, 'utf-8'))
			expect(pkg.scripts['ai:check']).toBe('vue-tsc --noEmit --pretty false')
			expect(pkg.scripts['tasks']).toBe('katlux-tasks')

			pkg.scripts['tasks'] = 'custom-tasks'
			writeFileSync(pkgPath, JSON.stringify(pkg, null, 2))

			const res2 = injectPackageScript({ projectRoot: tempDir, dryRun: false })
			expect(res2.tasks?.status).toBe('already_exists')
			expect(JSON.parse(readFileSync(pkgPath, 'utf-8')).scripts['tasks']).toBe('custom-tasks')
		})
	})

	describe('syncSkills hash-based protection', () => {
		it('preserves user modifications to skill files across sync runs', async () => {
			const mockSrcDir = resolve(tempDir, 'source-skills')
			const mockDestDir = resolve(tempDir, '.agents/skills')
			mkdirSync(resolve(mockSrcDir, 'katlux-components'), { recursive: true })
			writeFileSync(resolve(mockSrcDir, 'KATLUX_INDEX.md'), '# Index v1')
			writeFileSync(resolve(mockSrcDir, 'katlux-components/SKILL.md'), '# Components v1')

			// Initial sync
			const res1 = await syncSkills({
				projectRoot: tempDir,
				skillsDir: mockDestDir,
				packagedSkillsDir: mockSrcDir,
				dryRun: false
			})
			expect(res1.copied).toBe(2)
			expect(readFileSync(resolve(mockDestDir, 'katlux-components/SKILL.md'), 'utf-8')).toBe('# Components v1')

			// User customizes the file locally
			writeFileSync(resolve(mockDestDir, 'katlux-components/SKILL.md'), '# Components v1 (User Custom Rules)')

			// Package releases v2
			writeFileSync(resolve(mockSrcDir, 'katlux-components/SKILL.md'), '# Components v2 (Official)')

			// Second sync run
			const res2 = await syncSkills({
				projectRoot: tempDir,
				skillsDir: mockDestDir,
				packagedSkillsDir: mockSrcDir,
				dryRun: false
			})

			expect(res2.skippedUserModified).toBe(1)
			expect(res2.preservedFiles).toContain('katlux-components/SKILL.md')
			// Content must remain the user's custom version!
			expect(readFileSync(resolve(mockDestDir, 'katlux-components/SKILL.md'), 'utf-8')).toBe('# Components v1 (User Custom Rules)')

			// If --force is passed, overwrites
			const res3 = await syncSkills({
				projectRoot: tempDir,
				skillsDir: mockDestDir,
				packagedSkillsDir: mockSrcDir,
				force: true,
				dryRun: false
			})
			expect(res3.copied).toBe(2)
			expect(readFileSync(resolve(mockDestDir, 'katlux-components/SKILL.md'), 'utf-8')).toBe('# Components v2 (Official)')
		})

		it('returns no_packaged_skills status if packaged skills directory is missing', async () => {
			const mockDestDir = resolve(tempDir, '.agents/skills')
			const res = await syncSkills({
				projectRoot: tempDir,
				skillsDir: mockDestDir,
				packagedSkillsDir: resolve(tempDir, 'non-existent-skills'),
				dryRun: false
			})

			expect(res.status).toBe('no_packaged_skills')
			expect(res.copied).toBe(0)
		})
	})

	describe('syncAiReference (Dev Hook in module.ts)', () => {
		it('only syncs skills and NEVER creates AGENTS.md, rules.md, .cursor, .vscode, or touches package.json', () => {
			const mockSrcDir = resolve(tempDir, 'dist/skills')
			mkdirSync(resolve(mockSrcDir, 'katlux-config'), { recursive: true })
			writeFileSync(resolve(mockSrcDir, 'KATLUX_INDEX.md'), '# Katlux Index')
			writeFileSync(resolve(mockSrcDir, 'katlux-config/SKILL.md'), '# Katlux Config')

			const mockPkgPath = resolve(tempDir, 'package.json')
			writeFileSync(mockPkgPath, JSON.stringify({ name: 'consumer-app', version: '1.0.0' }, null, 2))

			const fakeResolve = (...parts: string[]) => {
				if (parts[0] === '../dist/skills') return mockSrcDir
				if (parts[0] === '../package.json') return mockPkgPath
				return resolve(tempDir, ...parts)
			}

			syncAiReference(tempDir, fakeResolve)

			// Skills should exist
			expect(existsSync(resolve(tempDir, '.agents/skills/KATLUX_INDEX.md'))).toBe(true)
			expect(existsSync(resolve(tempDir, '.agents/skills/katlux-config/SKILL.md'))).toBe(true)
			expect(existsSync(resolve(tempDir, '.agents/skills/.katlux-manifest.json'))).toBe(true)

			// ZERO SIDE EFFECTS in tracked repo or IDE configs:
			expect(existsSync(resolve(tempDir, 'AGENTS.md'))).toBe(false)
			expect(existsSync(resolve(tempDir, '.agents/rules/rules.md'))).toBe(false)
			expect(existsSync(resolve(tempDir, '.agents/mcp_config.json'))).toBe(false)
			expect(existsSync(resolve(tempDir, '.cursor'))).toBe(false)
			expect(existsSync(resolve(tempDir, '.vscode'))).toBe(false)

			// package.json must NOT have been injected with ai:check
			const pkgAfter = JSON.parse(readFileSync(mockPkgPath, 'utf-8'))
			expect(pkgAfter.scripts).toBeUndefined()
		})
	})

	describe('Supply Chain & Repo Hygiene: Nuxt Module autoAiReference Default (BUG-051)', () => {
		const mockNuxt = {
			options: {
				dev: true,
				rootDir: tempDir,
				build: { transpile: [] },
				css: []
			},
			hook: () => {}
		}

		it('defaults autoAiReference to false so consumer repos remain untouched by default', async () => {
			const resolvedDefaults = await (katluxToolkitModule as any).getOptions({}, mockNuxt)
			expect(resolvedDefaults.autoAiReference).toBe(false)
		})

		it('honors opt-in autoAiReference: true when explicitly enabled by consumer', async () => {
			const resolvedOptions = await (katluxToolkitModule as any).getOptions({ autoAiReference: true }, mockNuxt)
			expect(resolvedOptions.autoAiReference).toBe(true)
		})
	})

	describe('Supply Chain & Repo Hygiene: CLI MCP Version Pinning (BUG-051)', () => {
		it('pins @katlux/mcp-core, @katlux/mcp-helper, and @katlux/mcp-workflow when resolving MCP spawn command', () => {
			const mcpCmd = resolveMcpCommand(tempDir)
			expect(mcpCmd.command).toBe(process.platform === 'win32' ? 'npx.cmd' : 'npx')
			expect(mcpCmd.args[0]).toBe('-y')
			expect(mcpCmd.args[1]).toBe('-p')
			expect(mcpCmd.args[2]).toMatch(/^@katlux\/mcp-core@\d+\.\d+\.\d+/)
			expect(mcpCmd.args[3]).toBe('-p')
			expect(mcpCmd.args[4]).toMatch(/^@katlux\/mcp-helper@\d+\.\d+\.\d+/)
			expect(mcpCmd.args[5]).toBe('-p')
			expect(mcpCmd.args[6]).toMatch(/^@katlux\/mcp-workflow@\d+\.\d+\.\d+/)
			expect(mcpCmd.args.slice(7)).toEqual([
				'katlux-mcp-core',
				'--plugin',
				'@katlux/mcp-helper',
				'--plugin',
				'@katlux/mcp-workflow'
			])
		})

		it('forwards CLI arguments after the pinned package specifiers and plugin flags', () => {
			const mcpCmd = resolveMcpCommand(tempDir, ['--stats', '--json'])
			expect(mcpCmd.args[0]).toBe('-y')
			expect(mcpCmd.args[1]).toBe('-p')
			expect(mcpCmd.args[2]).toMatch(/^@katlux\/mcp-core@/)
			expect(mcpCmd.args.slice(-2)).toEqual(['--stats', '--json'])
		})

		it('ignores consumer node_modules and resolves mcpVersion from consumer package.json and lockfiles instead', () => {
			const corePkg = JSON.parse(readFileSync(resolve(__dirname, '../../packages/katlux-mcp-core/package.json'), 'utf-8'))
			const consumerMcpDir = resolve(tempDir, 'node_modules/@katlux/mcp-core')
			mkdirSync(consumerMcpDir, { recursive: true })
			writeFileSync(resolve(consumerMcpDir, 'package.json'), JSON.stringify({
				name: '@katlux/mcp-core',
				version: '0.9.9-forbidden'
			}))

			// Without consumer package.json/lockfile, node_modules must NOT be read
			const fallbackVersions = resolvePackageVersions(tempDir)
			expect(fallbackVersions.mcpVersion).toBe(corePkg.version)
			expect(fallbackVersions.mcpVersion).not.toBe('0.9.9-forbidden')

			// Resolves from consumer package.json when declared
			writeFileSync(resolve(tempDir, 'package.json'), JSON.stringify({
				name: 'consumer-app',
				devDependencies: {
					'@katlux/mcp-core': '^0.2.0-declared.1'
				}
			}))
			expect(resolvePackageVersions(tempDir).mcpVersion).toBe('0.2.0-declared.1')
			expect(resolveMcpCommand(tempDir).args.slice(0, 7)).toEqual([
				'-y',
				'-p',
				'@katlux/mcp-core@0.2.0-declared.1',
				'-p',
				'@katlux/mcp-helper@0.2.0-declared.1',
				'-p',
				'@katlux/mcp-workflow@0.2.0-declared.1'
			])

			// Lockfile exact version takes precedence over package.json range and never reads node_modules
			writeFileSync(resolve(tempDir, 'package-lock.json'), JSON.stringify({
				name: 'consumer-app',
				lockfileVersion: 3,
				packages: {
					'node_modules/@katlux/mcp-core': {
						version: '0.2.0-locked.2'
					}
				}
			}))
			expect(resolvePackageVersions(tempDir).mcpVersion).toBe('0.2.0-locked.2')
			expect(resolveMcpCommand(tempDir).args.slice(0, 7)).toEqual([
				'-y',
				'-p',
				'@katlux/mcp-core@0.2.0-locked.2',
				'-p',
				'@katlux/mcp-helper@0.2.0-locked.2',
				'-p',
				'@katlux/mcp-workflow@0.2.0-locked.2'
			])
		})

		it('resolves mcpVersion from pnpm-lock.yaml and yarn.lock without reading node_modules', () => {
			writeFileSync(resolve(tempDir, 'pnpm-lock.yaml'), `lockfileVersion: '9.0'
packages:
  '@katlux/mcp-core@0.3.0-pnpm.1':
    resolution: {integrity: sha512-test}
`)
			expect(resolvePackageVersions(tempDir).mcpVersion).toBe('0.3.0-pnpm.1')
			rmSync(resolve(tempDir, 'pnpm-lock.yaml'))

			writeFileSync(resolve(tempDir, 'yarn.lock'), `# yarn lockfile v1
"@katlux/mcp-core@^0.3.0-yarn.1":
  version "0.3.0-yarn.1"
`)
			expect(resolvePackageVersions(tempDir).mcpVersion).toBe('0.3.0-yarn.1')
			expect(resolvePackageVersions(tempDir).mcpHelperVersion).toBe('0.3.0-yarn.1')
			expect(resolvePackageVersions(tempDir).mcpWorkflowVersion).toBe('0.3.0-yarn.1')
		})

		it('propagates consumer pinned versions consistently across all IDE configs generated by runAiInit --all', async () => {
			writeFileSync(resolve(tempDir, 'package.json'), JSON.stringify({
				name: 'consumer-nuxt-app',
				devDependencies: {
					'@katlux/mcp-helper': '^0.5.0-alpha.2'
				}
			}))
			writeFileSync(resolve(tempDir, 'package-lock.json'), JSON.stringify({
				name: 'consumer-nuxt-app',
				lockfileVersion: 3,
				packages: {
					'node_modules/@katlux/mcp-core': { version: '0.5.0-locked.9' },
					'node_modules/@katlux/mcp-helper': { version: '0.5.0-locked.9' },
					'node_modules/@katlux/mcp-workflow': { version: '0.5.0-locked.9' }
				}
			}))

			const exitCode = await runAiInit({ projectRoot: tempDir, args: ['--all'] })
			expect(exitCode).toBe(0)

			const expectedArgs = [
				'-y',
				'-p', '@katlux/mcp-core@0.5.0-locked.9',
				'-p', '@katlux/mcp-helper@0.5.0-locked.9',
				'-p', '@katlux/mcp-workflow@0.5.0-locked.9',
				'katlux-mcp-core',
				'--plugin', '@katlux/mcp-helper',
				'--plugin', '@katlux/mcp-workflow'
			]

			const agentsCfg = JSON.parse(readFileSync(resolve(tempDir, '.agents/mcp_config.json'), 'utf-8'))
			const cursorCfg = JSON.parse(readFileSync(resolve(tempDir, '.cursor/mcp.json'), 'utf-8'))
			const vscodeCfg = JSON.parse(readFileSync(resolve(tempDir, '.vscode/mcp.json'), 'utf-8'))
			const continueYaml = readFileSync(resolve(tempDir, '.continue/mcpServers/katlux.yaml'), 'utf-8')

			expect(agentsCfg.mcpServers.katlux.args).toEqual(expectedArgs)
			expect(cursorCfg.mcpServers.katlux.args).toEqual(expectedArgs)
			expect(vscodeCfg.servers.katlux.args).toEqual(expectedArgs)
			expect(continueYaml).toContain('"@katlux/mcp-core@0.5.0-locked.9"')
			expect(continueYaml).toContain('"@katlux/mcp-helper@0.5.0-locked.9"')
			expect(continueYaml).toContain('"@katlux/mcp-workflow@0.5.0-locked.9"')
			expect(continueYaml).toContain('- katlux-mcp-core')
			expect(continueYaml).toContain('- --plugin')
		})
	})

	describe('Local AI Cheat Card & VS Code Local AI Rules (Continue, Cline/Roo, Copilot)', () => {
		it('enforces the ~350-token budget and includes all required Katlux rules and MCP triggers', () => {
			const cheatCard = buildKatluxLocalCheatCard()
			const estimatedAt375 = estimateTokens(cheatCard)
			const estimatedAt400 = Math.ceil(cheatCard.length / 4)

			expect(estimatedAt375).toBeLessThanOrEqual(350)
			expect(estimatedAt400).toBeLessThanOrEqual(350)
			expect(estimatedAt375).toBeGreaterThanOrEqual(200)

			// Zero-Import, Pug + CSS variable standards, node_modules ban
			expect(cheatCard).toContain('Zero-Import')
			expect(cheatCard).toContain('auto-imported')
			expect(cheatCard).toContain('NEVER import in .vue')
			expect(cheatCard).toContain('<template lang="pug">')
			expect(cheatCard).toContain('var(--primary-500)')
			expect(cheatCard).toContain('var(--border-radius-md)')
			expect(cheatCard).toContain('[data-preset~="name"]')
			expect(cheatCard).toContain('node_modules/**')

			// Core K* components & C*DataProvider classes
			expect(cheatCard).toContain('KDatatable')
			expect(cheatCard).toContain('KModal')
			expect(cheatCard).toContain('KButton')
			expect(cheatCard).toContain('CFlatClientDataProvider')
			expect(cheatCard).toContain('CAPIFlatClientDataProvider')
			expect(cheatCard).toContain('CAPIFlatServerDataProvider')
			expect(cheatCard).toContain('CTreeClientDataProvider')
			expect(cheatCard).toContain('CAPITreeServerDataProvider')
			expect(cheatCard).toContain(':dataProvider="p"')

			// Direct MCP tool call examples
			expect(cheatCard).toContain('katlux_query')
			expect(cheatCard).toContain('katlux_inspect_project')
			expect(cheatCard).toContain('katlux_scaffold')
			expect(cheatCard).toContain('katlux_validate_code')
			expect(cheatCard).toContain('katlux_workflow_task')
		})

		it('generates Continue (.continuerules + .continue/mcpServers/katlux.yaml) when --continue is passed', async () => {
			const { mcpVersion } = resolvePackageVersions(tempDir)
			const exitCode = await runAiInit({ projectRoot: tempDir, args: ['--continue'] })
			expect(exitCode).toBe(0)

			const expectedCard = buildKatluxLocalCheatCard()
			expect(readFileSync(resolve(tempDir, '.continuerules'), 'utf-8')).toBe(expectedCard)

			const yaml = readFileSync(resolve(tempDir, '.continue/mcpServers/katlux.yaml'), 'utf-8')
			expect(yaml).toContain('schema: v1')
			expect(yaml).toContain('mcpServers:')
			expect(yaml).toContain('- name: katlux')
			expect(yaml).toContain(`"@katlux/mcp-core@${mcpVersion}"`)
			expect(yaml).toContain(`"@katlux/mcp-helper@${mcpVersion}"`)
			expect(yaml).toContain(`"@katlux/mcp-workflow@${mcpVersion}"`)
			expect(yaml).toContain('- katlux-mcp-core')
			expect(yaml).toContain('- --plugin')

			expect(existsSync(resolve(tempDir, '.clinerules'))).toBe(false)
			expect(existsSync(resolve(tempDir, '.github/copilot-instructions.md'))).toBe(false)
			expect(existsSync(resolve(tempDir, '.vscode'))).toBe(false)
		})

		it('generates .clinerules when --cline is passed', async () => {
			const exitCode = await runAiInit({ projectRoot: tempDir, args: ['--cline'] })
			expect(exitCode).toBe(0)

			expect(readFileSync(resolve(tempDir, '.clinerules'), 'utf-8')).toBe(buildKatluxLocalCheatCard())
			expect(existsSync(resolve(tempDir, '.continuerules'))).toBe(false)
			expect(existsSync(resolve(tempDir, '.continue/mcpServers/katlux.yaml'))).toBe(false)
			expect(existsSync(resolve(tempDir, '.github/copilot-instructions.md'))).toBe(false)
		})

		it('generates all local AI targets with --local and integrates cleanly with --vscode', async () => {
			const localExit = await runAiInit({ projectRoot: tempDir, args: ['--local'] })
			expect(localExit).toBe(0)

			const expectedCard = buildKatluxLocalCheatCard()
			expect(readFileSync(resolve(tempDir, '.continuerules'), 'utf-8')).toBe(expectedCard)
			expect(readFileSync(resolve(tempDir, '.clinerules'), 'utf-8')).toBe(expectedCard)
			expect(readFileSync(resolve(tempDir, '.github/copilot-instructions.md'), 'utf-8')).toBe(expectedCard)
			expect(existsSync(resolve(tempDir, '.continue/mcpServers/katlux.yaml'))).toBe(true)
			expect(existsSync(resolve(tempDir, '.vscode/mcp.json'))).toBe(false)

			const vscodeDir = resolve(tempDir, 'vscode-proj')
			mkdirSync(vscodeDir, { recursive: true })
			const vscodeExit = await runAiInit({ projectRoot: vscodeDir, args: ['--vscode'] })
			expect(vscodeExit).toBe(0)
			expect(existsSync(resolve(vscodeDir, '.vscode/mcp.json'))).toBe(true)
			expect(existsSync(resolve(vscodeDir, '.vscode/settings.json'))).toBe(true)
			expect(readFileSync(resolve(vscodeDir, '.continuerules'), 'utf-8')).toBe(expectedCard)
			expect(readFileSync(resolve(vscodeDir, '.clinerules'), 'utf-8')).toBe(expectedCard)
			expect(readFileSync(resolve(vscodeDir, '.github/copilot-instructions.md'), 'utf-8')).toBe(expectedCard)
			expect(existsSync(resolve(vscodeDir, '.continue/mcpServers/katlux.yaml'))).toBe(true)
		})

		it('preserves existing user-customized rule files non-destructively unless --force is passed and respects --dry-run', async () => {
			// Dry-run does not create files
			const dryExit = await runAiInit({ projectRoot: tempDir, args: ['--local', '--dry-run'] })
			expect(dryExit).toBe(0)
			expect(existsSync(resolve(tempDir, '.continuerules'))).toBe(false)
			expect(existsSync(resolve(tempDir, '.continue/mcpServers/katlux.yaml'))).toBe(false)
			expect(existsSync(resolve(tempDir, '.clinerules'))).toBe(false)
			expect(existsSync(resolve(tempDir, '.github/copilot-instructions.md'))).toBe(false)

			// Seed custom rule files
			mkdirSync(resolve(tempDir, '.continue/mcpServers'), { recursive: true })
			mkdirSync(resolve(tempDir, '.github'), { recursive: true })
			const customContinue = '# Custom Continue Rules\nUse custom store.\n'
			const customYaml = 'name: Custom Katlux\nversion: 0.0.1\nschema: v1\n'
			const customCline = '# Custom Cline Rules\n'
			const customCopilot = '# Custom Copilot Instructions\n'

			writeFileSync(resolve(tempDir, '.continuerules'), customContinue, 'utf-8')
			writeFileSync(resolve(tempDir, '.continue/mcpServers/katlux.yaml'), customYaml, 'utf-8')
			writeFileSync(resolve(tempDir, '.clinerules'), customCline, 'utf-8')
			writeFileSync(resolve(tempDir, '.github/copilot-instructions.md'), customCopilot, 'utf-8')

			// Without --force, all customized files are preserved
			const resPreserve = scaffoldLocalAiRules({
				projectRoot: tempDir,
				withContinue: true,
				withCline: true,
				withCopilot: true,
				mcpVersion: '0.1.0-alpha.28',
				force: false,
				dryRun: false
			})
			expect(resPreserve.created).toEqual([])
			expect(resPreserve.overwritten).toEqual([])
			expect(resPreserve.preserved).toEqual([
				'.continuerules',
				'.continue/mcpServers/katlux.yaml',
				'.clinerules',
				'.github/copilot-instructions.md'
			])
			expect(readFileSync(resolve(tempDir, '.continuerules'), 'utf-8')).toBe(customContinue)
			expect(readFileSync(resolve(tempDir, '.continue/mcpServers/katlux.yaml'), 'utf-8')).toBe(customYaml)
			expect(readFileSync(resolve(tempDir, '.clinerules'), 'utf-8')).toBe(customCline)
			expect(readFileSync(resolve(tempDir, '.github/copilot-instructions.md'), 'utf-8')).toBe(customCopilot)

			// With --force, files are overwritten
			const forceExit = await runAiInit({ projectRoot: tempDir, args: ['--local', '--force'] })
			expect(forceExit).toBe(0)
			const expectedCard = buildKatluxLocalCheatCard()
			expect(readFileSync(resolve(tempDir, '.continuerules'), 'utf-8')).toBe(expectedCard)
			expect(readFileSync(resolve(tempDir, '.clinerules'), 'utf-8')).toBe(expectedCard)
			expect(readFileSync(resolve(tempDir, '.github/copilot-instructions.md'), 'utf-8')).toBe(expectedCard)
			expect(readFileSync(resolve(tempDir, '.continue/mcpServers/katlux.yaml'), 'utf-8')).toBe(
				buildContinueMcpYaml({ mcpVersion: resolvePackageVersions(tempDir).mcpVersion, isMonorepo: false })
			)
		})
	})
})

