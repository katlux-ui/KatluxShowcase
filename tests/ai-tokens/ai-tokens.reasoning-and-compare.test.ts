import { existsSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
	analyzeSession,
	antigravityAdapter,
	buildComparisonMetrics,
	claudeCodeAdapter,
	codexAdapter,
	cursorAdapter,
	estimateTokens,
	generateComparisonReport,
	getConversationPreviewFast,
	getConversations,
	parseCompareArgs,
	renderComparisonView,
	renderSingleConversationDetailView,
	resolveSessionForCompare
} from '../../packages/katlux-toolkit/bin/ai-tokens.mjs'

// eslint-disable-next-line no-control-regex -- Strip ANSI SGR escape sequences in test helper
const stripAnsi = (value: string) => value.replace(/\x1b\[[0-9;]*m/g, '')

function writeAntigravitySession(brainRoot: string, id: string, steps: Record<string, unknown>[]) {
	const convDir = join(brainRoot, id)
	const logsDir = join(convDir, '.system_generated', 'logs')
	mkdirSync(logsDir, { recursive: true })
	const transcriptFile = join(logsDir, 'transcript.jsonl')
	writeFileSync(transcriptFile, steps.map(s => JSON.stringify(s)).join('\n') + '\n', 'utf8')
	return { convDir, transcriptFile }
}

describe('ai-tokens reasoning breakdown, cumulative multi-turn context, and --compare mode', () => {
	let tempRoot: string
	const originalCwd = process.cwd()

	beforeEach(() => {
		tempRoot = mkdtempSync(join(tmpdir(), 'ai-tokens-compare-'))
		process.env.ANTIGRAVITY_BRAIN_DIR = tempRoot
	})

	afterEach(() => {
		process.chdir(originalCwd)
		delete process.env.ANTIGRAVITY_BRAIN_DIR
		delete process.env.CLAUDE_PROJECTS_DIR
		delete process.env.CURSOR_PROJECTS_DIR
		delete process.env.CODEX_SESSIONS_DIR
		vi.restoreAllMocks()
		rmSync(tempRoot, { recursive: true, force: true })
	})

	describe('reasoning token separation and cumulative multi-turn input accounting', () => {
		it('separates step.thinking into reasoningTokens and computes step-by-step cumulative input context', () => {
			const userPrompt = 'Build orders table with filtering. ' + 'x'.repeat(300) // ~334 chars
			const firstReply = 'Reading Orders.vue.'
			const firstThinking = 'T'.repeat(750) // 200 tokens of reasoning
			const fileContent = 'F'.repeat(1500) // 400 tokens of file read
			const secondReply = 'Updated Orders.vue cleanly.'
			const secondThinking = 'R'.repeat(375) // 100 tokens of reasoning

			const steps = [
				{
					step_index: 0,
					type: 'USER_INPUT',
					created_at: '2026-12-16T10:00:00Z',
					content: `<USER_REQUEST>${userPrompt}</USER_REQUEST>`
				},
				{
					step_index: 1,
					type: 'PLANNER_RESPONSE',
					created_at: '2026-12-16T10:00:02Z',
					thinking: firstThinking,
					content: firstReply,
					tool_calls: [{ name: 'read_file', args: { Path: '/repo/pages/Orders.vue' } }]
				},
				{
					step_index: 2,
					type: 'VIEW_FILE',
					created_at: '2026-12-16T10:00:04Z',
					content: fileContent
				},
				{
					step_index: 3,
					type: 'PLANNER_RESPONSE',
					created_at: '2026-12-16T10:00:08Z',
					thinking: secondThinking,
					content: secondReply,
					tool_calls: [
						{
							name: 'write_file',
							args: {
								Path: '/repo/pages/Orders.vue',
								CodeContent: 'line1\nline2\nline3\nline4\nline5'
							}
						}
					]
				}
			]

			const { convDir } = writeAntigravitySession(tempRoot, 'sess-reasoning', steps)
			const preview = getConversationPreviewFast(convDir)
			const analyzed = analyzeSession(steps, 'sess-reasoning', new Date('2026-12-16T10:01:00Z'), 'KatluxShowcase')

			expect(preview.estimatedTokens).toBe(analyzed.totalTokens)
			expect(analyzed.reasoningTokens).toBe(estimateTokens(firstThinking.length + secondThinking.length))
			expect(analyzed.reasoningTokens).toBe(300)
			expect(analyzed.categories.REASONING.count).toBe(2)
			expect(analyzed.categories.REASONING.tokens).toBe(300)

			const expectedOutputChars =
				firstReply.length +
				1 +
				JSON.stringify(steps[1].tool_calls).length +
				secondReply.length +
				1 +
				JSON.stringify(steps[3].tool_calls).length
			expect(analyzed.outputTokens).toBe(estimateTokens(expectedOutputChars))
			expect(analyzed.turnCount).toBe(2)
			expect(analyzed.userTurns).toBe(1)
			expect(analyzed.touchedLoc).toBe(5)

			// Turn 1 input = step 0; Turn 2 input = step 0 + step 1 non-thinking output + step 2
			const turn1Input = estimateTokens((steps[0].content as string).length)
			const step1NonThinkingLen = firstReply.length + 1 + JSON.stringify(steps[1].tool_calls).length
			const turn2Input = estimateTokens((steps[0].content as string).length + step1NonThinkingLen + fileContent.length)
			expect(analyzed.estimatedCumulativeInputTokens).toBe(turn1Input + turn2Input)
			expect(analyzed.cumulativeInputTokens).toBe(analyzed.estimatedCumulativeInputTokens)
			expect(analyzed.cumulativeInputTokens).toBeGreaterThan(analyzed.inputTokens)
			expect(analyzed.contextAmplification).toBeGreaterThan(1)
		})

		it('reads native IDE usage fields and reasoning blocks across Claude Code, Cursor, and Codex adapters', () => {
			// 1. Claude Code with thinking blocks & Anthropic usage fields
			const claudeProj = join(tempRoot, 'claude-root', '-home-dev-projects-OrdersApp')
			mkdirSync(claudeProj, { recursive: true })
			const claudeFile = join(claudeProj, 'claude-ab.jsonl')
			writeFileSync(
				claudeFile,
				[
					JSON.stringify({
						type: 'user',
						timestamp: '2026-12-16T11:00:00Z',
						message: { role: 'user', content: 'Add status filter to Orders table' }
					}),
					JSON.stringify({
						type: 'assistant',
						timestamp: '2026-12-16T11:00:04Z',
						message: {
							role: 'assistant',
							usage: {
								input_tokens: 1200,
								cache_read_input_tokens: 4000,
								cache_creation_input_tokens: 800,
								output_tokens: 250
							},
							content: [
								{ type: 'thinking', thinking: 'Checking Katlux MCP component API first.' },
								{ type: 'text', text: 'Inspecting project with Katlux MCP.' },
								{ type: 'tool_use', name: 'mcp__katlux__katlux_inspect_project', input: { scope: 'components', target: 'orders' } }
							]
						}
					}),
					JSON.stringify({
						type: 'assistant',
						timestamp: '2026-12-16T11:00:10Z',
						message: {
							role: 'assistant',
							usage: {
								input_tokens: 500,
								cache_read_input_tokens: 6000,
								output_tokens: 320
							},
							content: [
								{ type: 'thinking', thinking: 'Applying edit.' },
								{ type: 'text', text: 'Updated Orders.vue.' },
								{
									type: 'tool_use',
									name: 'Edit',
									input: { file_path: 'pages/Orders.vue', old_string: 'a', new_string: 'a\nb\nc' }
								}
							]
						}
					})
				].join('\n') + '\n',
				'utf8'
			)

			const claudePreview = claudeCodeAdapter.getConversationPreviewFast(claudeFile)
			const claudeSteps = claudeCodeAdapter.parseTranscript(claudeFile)
			const claudeSession = claudeCodeAdapter.analyzeSession(claudeSteps, 'claude-ab', new Date(), claudePreview.project)

			expect(claudePreview.estimatedTokens).toBe(claudeSession.totalTokens)
			expect(claudeSession.nativeUsage.hasNativeUsage).toBe(true)
			expect(claudeSession.nativeUsage.inputTokens).toBe(1200 + 4000 + 800 + 500 + 6000)
			expect(claudeSession.cumulativeInputTokens).toBe(12500)
			expect(claudeSession.reasoningTokens).toBe(
				estimateTokens('Checking Katlux MCP component API first.'.length + 'Applying edit.'.length)
			)
			expect(claudeSession.mcpCalls.inspectProject).toBe(1)
			expect(claudeSession.mcpCalls.total).toBe(1)
			expect(claudeSession.touchedLoc).toBe(3)

			// 2. Cursor with thinking block + usage
			const cursorProj = join(tempRoot, 'cursor-root', '-home-dev-projects-OrdersApp', 'agent-transcripts')
			mkdirSync(cursorProj, { recursive: true })
			const cursorFile = join(cursorProj, 'cursor-ab.jsonl')
			writeFileSync(
				cursorFile,
				[
					JSON.stringify({ role: 'user', content: 'Refactor button' }),
					JSON.stringify({
						role: 'assistant',
						usage: { input_tokens: 3400, output_tokens: 180, reasoning_tokens: 90 },
						message: {
							content: [
								{ type: 'thinking', thinking: 'Checking props.' },
								{ type: 'text', text: 'Done.' }
							]
						}
					})
				].join('\n') + '\n',
				'utf8'
			)
			const cursorPreview = cursorAdapter.getConversationPreviewFast(cursorFile)
			const cursorSession = cursorAdapter.analyzeSession(
				cursorAdapter.parseTranscript(cursorFile),
				'cursor-ab',
				new Date(),
				cursorPreview.project
			)
			expect(cursorPreview.estimatedTokens).toBe(cursorSession.totalTokens)
			expect(cursorSession.cumulativeInputTokens).toBe(3400)
			expect(cursorSession.reasoningTokens).toBe(estimateTokens('Checking props.'.length))

			// 3. Codex CLI with reasoning response_item + token_count event_msg
			const codexDay = join(tempRoot, 'codex-root', '2026', '12', '16')
			mkdirSync(codexDay, { recursive: true })
			const codexFile = join(codexDay, 'rollout-ab.jsonl')
			writeFileSync(
				codexFile,
				[
					JSON.stringify({ type: 'session_meta', payload: { cwd: '/home/dev/projects/OrdersApp' } }),
					JSON.stringify({ type: 'response_item', payload: { role: 'user', content: [{ type: 'input_text', text: 'Patch config' }] } }),
					JSON.stringify({ type: 'response_item', payload: { type: 'reasoning', summary: [{ type: 'summary_text', text: 'Inspecting nuxt config keys.' }] } }),
					JSON.stringify({
						type: 'response_item',
						payload: {
							type: 'function_call',
							name: 'apply_patch',
							arguments: JSON.stringify({ patch: '*** Begin Patch\n+const x = 1\n+const y = 2\n*** End Patch' })
						}
					}),
					JSON.stringify({
						type: 'event_msg',
						payload: {
							type: 'token_count',
							info: {
								last_token_usage: { input_tokens: 4200, cached_input_tokens: 3000, output_tokens: 210, reasoning_output_tokens: 80 },
								total_token_usage: { input_tokens: 4200, cached_input_tokens: 3000, output_tokens: 210, reasoning_output_tokens: 80 }
							}
						}
					})
				].join('\n') + '\n',
				'utf8'
			)
			const codexPreview = codexAdapter.getConversationPreviewFast(codexFile)
			const codexSteps = codexAdapter.parseTranscript(codexFile)
			const codexSession = codexAdapter.analyzeSession(codexSteps, 'rollout-ab', new Date(), codexPreview.project)
			expect(codexPreview.estimatedTokens).toBe(codexSession.totalTokens)
			expect(codexSession.cumulativeInputTokens).toBe(4200)
			expect(codexSession.nativeUsage.cachedInputTokens).toBe(3000)
			expect(codexSession.reasoningTokens).toBe(estimateTokens('Inspecting nuxt config keys.'.length))
			expect(codexSession.touchedLoc).toBe(2)
		})

		it('renders separated reasoning tokens and cumulative input context in detail view', () => {
			const steps = [
				{ step_index: 0, type: 'USER_INPUT', created_at: '2026-12-16T09:00:00Z', content: '<USER_REQUEST>Build page in /Desktop/projects/OrdersApp</USER_REQUEST>' },
				{ step_index: 1, type: 'PLANNER_RESPONSE', created_at: '2026-12-16T09:00:05Z', thinking: 'Reasoning deeply about layout.', content: 'Created page.' }
			]
			writeAntigravitySession(tempRoot, 'detail-reasoning', steps)
			const convs = getConversations()
			const logs: string[] = []
			vi.spyOn(console, 'log').mockImplementation((...args) => logs.push(stripAnsi(args.join(' '))))

			renderSingleConversationDetailView(convs[0], convs, false, antigravityAdapter)
			const output = logs.join('\n')
			expect(output).toContain('Cumulative Input:')
			expect(output).toContain('Output (Code):')
			expect(output).toContain('Reasoning/Think:')
			expect(output).toContain('Touched LOC:')
		})
	})

	describe('--compare <baseline> <katlux> A/B reporting', () => {
		it('parses --compare flags and rejects incomplete target pairs', () => {
			expect(parseCompareArgs([])).toBeNull()
			expect(parseCompareArgs(['--compare', 'base-1', 'katlux-2'])).toEqual({
				baseline: 'base-1',
				katlux: 'katlux-2'
			})
			expect(parseCompareArgs(['--compare=base-1,katlux-2', '--md'])).toEqual({
				baseline: 'base-1',
				katlux: 'katlux-2'
			})
			expect(() => parseCompareArgs(['--compare', 'only-one'])).toThrow(/Usage: --compare/)
			expect(() => parseCompareArgs(['--compare=only-one'])).toThrow(/Usage: --compare/)
		})

		it('computes side-by-side deltas and renders terminal, markdown, and saved reports', () => {
			const baselineSteps = [
				{ step_index: 0, type: 'USER_INPUT', created_at: '2026-12-16T12:00:00Z', content: '<USER_REQUEST>Build Orders page in /Desktop/projects/BenchApp</USER_REQUEST>' },
				{ step_index: 1, type: 'PLANNER_RESPONSE', created_at: '2026-12-16T12:00:02Z', input_tokens: 18000, output_tokens: 450, thinking: 'A'.repeat(1200), content: 'Scanning files.', tool_calls: [{ name: 'read_file', args: { Path: '/repo/a.vue' } }] },
				{ step_index: 2, type: 'VIEW_FILE', created_at: '2026-12-16T12:00:04Z', content: 'F'.repeat(4000) },
				{ step_index: 3, type: 'PLANNER_RESPONSE', created_at: '2026-12-16T12:00:06Z', input_tokens: 24000, output_tokens: 650, thinking: 'B'.repeat(1200), content: 'Writing custom table implementation and pagination logic.', tool_calls: [{ name: 'write_file', args: { Path: '/repo/Orders.vue', CodeContent: Array.from({ length: 10 }, (_, i) => `const row_${i} = 'custom-table-boilerplate-cell-renderer'`).join('\n') } }] },
				{ step_index: 4, type: 'PLANNER_RESPONSE', created_at: '2026-12-16T12:00:09Z', input_tokens: 28000, output_tokens: 300, thinking: 'C'.repeat(600), content: 'Done.' }
			]
			const katluxSteps = [
				{ step_index: 0, type: 'USER_INPUT', created_at: '2026-12-16T12:10:00Z', content: '<USER_REQUEST>Build Orders page in /Desktop/projects/BenchApp</USER_REQUEST>' },
				{
					step_index: 1,
					type: 'PLANNER_RESPONSE',
					created_at: '2026-12-16T12:10:02Z',
					input_tokens: 12000,
					output_tokens: 220,
					thinking: 'K'.repeat(375),
					content: 'Querying Katlux MCP.',
					tool_calls: [
						{ name: 'call_mcp_tool', args: { ServerName: 'katlux', ToolName: 'katlux_query', Arguments: { query: 'component:KDatatable' } } },
						{ name: 'call_mcp_tool', args: { ServerName: 'katlux', ToolName: 'katlux_validate_code', Arguments: { code: '...' } } }
					]
				},
				{
					step_index: 2,
					type: 'PLANNER_RESPONSE',
					created_at: '2026-12-16T12:10:05Z',
					input_tokens: 14000,
					output_tokens: 180,
					thinking: 'M'.repeat(375),
					content: 'Scaffolded Orders.vue.',
					tool_calls: [{ name: 'write_file', args: { Path: '/repo/Orders.vue', CodeContent: '1\n2\n3\n4' } }]
				}
			]

			const { convDir: baseDir } = writeAntigravitySession(tempRoot, 'aaaa1111-base', baselineSteps)
			const { convDir: katDir } = writeAntigravitySession(tempRoot, 'bbbb2222-katlux', katluxSteps)

			const allConvs = getConversations()
			const resolvedBase = resolveSessionForCompare('aaaa1111', allConvs, antigravityAdapter)
			const resolvedKatByPath = resolveSessionForCompare(katDir, allConvs, antigravityAdapter)

			const metrics = buildComparisonMetrics(resolvedBase.session, resolvedKatByPath.session, {
				baselineLabel: resolvedBase.label,
				katluxLabel: resolvedKatByPath.label
			})

			const byKey = Object.fromEntries(metrics.rows.map(r => [r.key, r]))
			expect(byKey.cumulativeInputTokens.baseline).toBe(70000)
			expect(byKey.cumulativeInputTokens.katlux).toBe(26000)
			expect(byKey.cumulativeInputTokens.delta).toBe(-44000)
			expect(byKey.cumulativeInputTokens.deltaPct).toBe(-62.9)

			expect(byKey.reasoningTokens.baseline).toBe(estimateTokens(3000))
			expect(byKey.reasoningTokens.katlux).toBe(estimateTokens(750))
			expect(byKey.reasoningTokens.delta).toBeLessThan(0)

			expect(byKey.outputTokens.delta).toBeLessThan(0)
			expect(byKey.turnCount.baseline).toBe(3)
			expect(byKey.turnCount.katlux).toBe(2)
			expect(byKey.turnCount.delta).toBe(-1)

			expect(byKey.mcpCalls.baseline).toBe(0)
			expect(byKey.mcpCalls.katlux).toBe(2)
			expect(byKey.mcpCalls.delta).toBe(2)

			expect(byKey.touchedLoc.baseline).toBe(10)
			expect(byKey.touchedLoc.katlux).toBe(4)
			expect(byKey.touchedLoc.delta).toBe(-6)

			const logs: string[] = []
			vi.spyOn(console, 'log').mockImplementation((...args) => logs.push(stripAnsi(args.join(' '))))

			// Terminal view
			renderComparisonView({
				baseline: resolvedBase.session,
				katlux: resolvedKatByPath.session,
				baselineLabel: 'Without Katlux',
				katluxLabel: 'With Katlux'
			})
			const termOutput = logs.join('\n')
			expect(termOutput).toContain('KATLUX A/B BENCHMARK COMPARISON')
			expect(termOutput).toContain('Cumulative Input Tokens')
			expect(termOutput).toContain('Output Tokens')
			expect(termOutput).toContain('Reasoning Tokens')
			expect(termOutput).toContain('Turn Count')
			expect(termOutput).toContain('MCP Calls')
			expect(termOutput).toContain('Touched LOC')

			// Markdown + save file
			logs.length = 0
			process.chdir(tempRoot)
			const mdReport = generateComparisonReport({
				baseline: resolvedBase.session,
				katlux: resolvedKatByPath.session,
				baselineLabel: 'Without Katlux',
				katluxLabel: 'With Katlux',
				asMarkdown: true,
				saveFile: true
			})
			expect(mdReport.markdown).toContain('| Cumulative Input Tokens | 70.0k | 26.0k | -44.0k | -62.9% |')
			expect(mdReport.markdown).toContain('| Turn Count | 3 | 2 | -1 | -33.3% |')
			expect(mdReport.markdown).toContain('| MCP Calls | 0 | 2 | +2 | +100.0% |')
			expect(mdReport.markdown).toContain('| Touched LOC | 10 | 4 | -6 | -60.0% |')

			const savedPath = join(tempRoot, 'token-comparison.md')
			expect(existsSync(savedPath)).toBe(true)
			expect(readFileSync(savedPath, 'utf8')).toContain('# With vs Without Katlux Token Benchmark Comparison')

			// Also verify resolving directly from a directory works for baseline
			expect(resolveSessionForCompare(baseDir, [], antigravityAdapter).session.cumulativeInputTokens).toBe(70000)
		})
	})

	describe('With-vs-Without Katlux benchmark specification', () => {
		it('documents reproducible A/B app tasks and --compare commands', () => {
			const specPath = join(originalCwd, 'docs', 'benchmarks', 'with-vs-without-katlux.md')
			expect(existsSync(specPath)).toBe(true)
			const content = readFileSync(specPath, 'utf8')
			expect(content).toContain('--compare')
			expect(content).toContain('Cumulative Input Tokens')
			expect(content).toContain('Reasoning Tokens')
			expect(content).toContain('Touched LOC')
			expect(content).toContain('Task B1')
			expect(content).toContain('Task B5')
		})
	})
})
