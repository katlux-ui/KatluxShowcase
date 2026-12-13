import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
	claudeCodeAdapter,
	codexAdapter,
	cursorAdapter,
	getIdeAdapter,
	parseIdeArg,
	SUPPORTED_IDES
} from '../../packages/katlux-toolkit/bin/ai-tokens.mjs'

describe('ai-tokens multi-IDE adapters & --ide CLI flag', () => {
	let tempRoot

	beforeEach(() => {
		tempRoot = mkdtempSync(join(tmpdir(), 'ai-tokens-ide-test-'))
	})

	afterEach(() => {
		delete process.env.CLAUDE_PROJECTS_DIR
		delete process.env.CURSOR_PROJECTS_DIR
		delete process.env.CODEX_SESSIONS_DIR
		rmSync(tempRoot, { recursive: true, force: true })
	})

	it('parses --ide flag with space, equals syntax, and defaults to antigravity', () => {
		expect(parseIdeArg([])).toBe('antigravity')
		expect(parseIdeArg(['--report', '-P', 'Katlux'])).toBe('antigravity')
		expect(parseIdeArg(['--ide', 'claude-code'])).toBe('claude-code')
		expect(parseIdeArg(['--ide=claude'])).toBe('claude')
		expect(parseIdeArg(['--ide'])).toBe('antigravity')
	})

	it('resolves supported IDE adapters and rejects unknown IDEs', () => {
		expect(SUPPORTED_IDES).toContain('antigravity')
		expect(SUPPORTED_IDES).toContain('claude-code')
		expect(SUPPORTED_IDES).toContain('cursor')
		expect(SUPPORTED_IDES).toContain('codex')

		expect(getIdeAdapter().name).toBe('antigravity')
		expect(getIdeAdapter('antigravity').name).toBe('antigravity')
		expect(getIdeAdapter('claude-code').name).toBe('claude-code')
		expect(getIdeAdapter('claude').name).toBe('claude-code')
		expect(getIdeAdapter('cursor').name).toBe('cursor')
		expect(getIdeAdapter('codex').name).toBe('codex')

		expect(() => getIdeAdapter('unknown-ide')).toThrow(/Unsupported IDE/)
	})

	it('normalizes Claude Code JSONL transcripts into shared analyzeSession format', () => {
		const projectDir = join(tempRoot, '-home-dev-projects-MyApp')
		mkdirSync(projectDir, { recursive: true })
		const sessionFile = join(projectDir, 'session-123.jsonl')

		const lines = [
			JSON.stringify({
				type: 'user',
				timestamp: '2026-11-19T10:00:00Z',
				cwd: '/home/dev/projects/MyApp',
				message: { role: 'user', content: 'Fix the login button bug' }
			}),
			JSON.stringify({
				type: 'assistant',
				timestamp: '2026-11-19T10:00:05Z',
				message: {
					role: 'assistant',
					content: [
						{ type: 'text', text: 'Let me inspect the login component.' },
						{ type: 'tool_use', name: 'read_file', input: { path: 'src/Login.vue' } }
					]
				}
			}),
			JSON.stringify({
				type: 'user',
				timestamp: '2026-11-19T10:00:06Z',
				message: {
					role: 'user',
					content: [{ type: 'tool_result', content: '<template><button>Login</button></template>' }]
				}
			})
		]
		writeFileSync(sessionFile, lines.join('\n') + '\n', 'utf8')
		process.env.CLAUDE_PROJECTS_DIR = tempRoot

		const conversations = claudeCodeAdapter.getConversations()
		expect(conversations).toHaveLength(1)
		expect(conversations[0].id).toBe('session-123')
		expect(conversations[0].project).toBe('MyApp')

		const preview = claudeCodeAdapter.getConversationPreviewFast(sessionFile, 'login')
		expect(preview.project).toBe('MyApp')
		expect(preview.fullTitle).toBe('Fix the login button bug')
		expect(preview.matchesSearch).toBe(true)
		expect(preview.estimatedTokens).toBeGreaterThan(0)

		const steps = claudeCodeAdapter.parseTranscript(sessionFile)
		expect(steps).toHaveLength(3)
		expect(steps[0].type).toBe('USER_INPUT')
		expect(steps[1].type).toBe('PLANNER_RESPONSE')
		expect(steps[1].tool_calls).toHaveLength(1)
		expect(steps[2].type).toBe('TOOL_RESULT')

		const session = claudeCodeAdapter.analyzeSession(steps, conversations[0].id, conversations[0].mtime, preview.project)
		expect(session.project).toBe('MyApp')
		expect(session.sessionTitle).toContain('Fix the login button bug')
		expect(session.totalSteps).toBe(3)
		expect(session.totalTokens).toBeGreaterThan(0)
		expect(preview.estimatedTokens).toBe(session.totalTokens)
		expect(conversations[0].createdAt.toISOString()).toBe('2026-11-19T10:00:00.000Z')
		expect(conversations[0].createdAt.getTime()).toBeLessThanOrEqual(conversations[0].lastActive.getTime())
		expect(session.userPrompts).toHaveLength(1)
	})

	it('normalizes Cursor agent-transcripts JSONL into shared analyzeSession format', () => {
		const projectDir = join(tempRoot, '-home-dev-projects-WebApp', 'agent-transcripts')
		mkdirSync(projectDir, { recursive: true })
		const sessionFile = join(projectDir, 'cursor-chat-1.jsonl')

		const lines = [
			JSON.stringify({
				role: 'user',
				timestamp: '2026-11-19T11:00:00Z',
				message: { content: 'Add dark mode toggle' }
			}),
			JSON.stringify({
				role: 'assistant',
				timestamp: '2026-11-19T11:00:05Z',
				message: {
					content: [
						{ type: 'text', text: 'Updating theme store.' },
						{ type: 'tool_use', name: 'edit_file', input: { path: 'src/theme.ts' } }
					]
				}
			})
		]
		writeFileSync(sessionFile, lines.join('\n') + '\n', 'utf8')
		process.env.CURSOR_PROJECTS_DIR = tempRoot

		const conversations = cursorAdapter.getConversations()
		expect(conversations).toHaveLength(1)
		expect(conversations[0].id).toBe('cursor-chat-1')
		expect(conversations[0].project).toBe('WebApp')

		const preview = cursorAdapter.getConversationPreviewFast(sessionFile, 'dark mode')
		expect(preview.project).toBe('WebApp')
		expect(preview.fullTitle).toBe('Add dark mode toggle')
		expect(preview.matchesSearch).toBe(true)

		const steps = cursorAdapter.parseTranscript(sessionFile)
		expect(steps).toHaveLength(2)
		expect(steps[0].type).toBe('USER_INPUT')
		expect(steps[1].type).toBe('PLANNER_RESPONSE')
		expect(steps[1].tool_calls).toHaveLength(1)

		const session = cursorAdapter.analyzeSession(steps, conversations[0].id, conversations[0].mtime, preview.project)
		expect(session.project).toBe('WebApp')
		expect(session.totalSteps).toBe(2)
		expect(session.totalTokens).toBeGreaterThan(0)
	})

	it('normalizes Codex CLI session JSONL into shared analyzeSession format', () => {
		const dayDir = join(tempRoot, '2026', '11', '19')
		mkdirSync(dayDir, { recursive: true })
		const sessionFile = join(dayDir, 'rollout-123.jsonl')

		const lines = [
			JSON.stringify({
				type: 'session_meta',
				timestamp: '2026-11-19T12:00:00Z',
				payload: { cwd: '/home/dev/projects/ApiService' }
			}),
			JSON.stringify({
				type: 'response_item',
				timestamp: '2026-11-19T12:00:01Z',
				payload: { role: 'user', content: [{ type: 'input_text', text: 'Optimize SQL query' }] }
			}),
			JSON.stringify({
				type: 'response_item',
				timestamp: '2026-11-19T12:00:05Z',
				payload: { type: 'function_call', name: 'run_command', arguments: '{"cmd":"psql"}' }
			}),
			JSON.stringify({
				type: 'response_item',
				timestamp: '2026-11-19T12:00:06Z',
				payload: { type: 'function_call_output', output: 'EXPLAIN ANALYZE ok' }
			})
		]
		writeFileSync(sessionFile, lines.join('\n') + '\n', 'utf8')
		process.env.CODEX_SESSIONS_DIR = tempRoot

		const conversations = codexAdapter.getConversations()
		expect(conversations).toHaveLength(1)
		expect(conversations[0].id).toBe('rollout-123')

		const preview = codexAdapter.getConversationPreviewFast(sessionFile, 'SQL')
		expect(preview.project).toBe('ApiService')
		expect(preview.fullTitle).toBe('Optimize SQL query')
		expect(preview.matchesSearch).toBe(true)

		const steps = codexAdapter.parseTranscript(sessionFile)
		expect(steps).toHaveLength(3)
		expect(steps[0].type).toBe('USER_INPUT')
		expect(steps[1].type).toBe('PLANNER_RESPONSE')
		expect(steps[2].type).toBe('TOOL_RESULT')

		const session = codexAdapter.analyzeSession(steps, conversations[0].id, conversations[0].mtime, preview.project)
		expect(session.project).toBe('ApiService')
		expect(session.totalSteps).toBe(3)
		expect(session.totalTokens).toBeGreaterThan(0)
	})
})

