import { mkdtempSync, mkdirSync, rmSync, utimesSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
	analyzeSession,
	antigravityAdapter,
	claudeCodeAdapter,
	generateWeekReport,
	getConversationPreviewFast,
	getConversations,
	getDisplayWidth,
	isInternalArtifactPath,
	normalizePromptTitle,
	padTopicEnd,
	parseTranscript,
	renderConversationListView,
	renderSingleConversationDetailView,
	TOPIC_COLUMN_WIDTH,
	truncateTopic
} from '../../packages/katlux-toolkit/bin/ai-tokens.mjs'

// eslint-disable-next-line no-control-regex -- Strip ANSI SGR escape sequences in test helper
const stripAnsi = (value: string) => value.replace(/\x1b\[[0-9;]*m/g, '')

function writeAntigravitySession(
	brainRoot: string,
	id: string,
	steps: Record<string, unknown>[],
	useFull = false
) {
	const convDir = join(brainRoot, id)
	const logsDir = join(convDir, '.system_generated', 'logs')
	mkdirSync(logsDir, { recursive: true })
	const fileName = useFull ? 'transcript_full.jsonl' : 'transcript.jsonl'
	const transcriptFile = join(logsDir, fileName)
	const payload = steps.map(s => JSON.stringify(s)).join('\n') + '\n'
	writeFileSync(transcriptFile, payload, 'utf8')
	return { convDir, transcriptFile }
}

describe('ai-tokens parsing, formatting, search, and reporting alignment', () => {
	let tempRoot: string

	beforeEach(() => {
		tempRoot = mkdtempSync(join(tmpdir(), 'ai-tokens-suite-'))
		process.env.ANTIGRAVITY_BRAIN_DIR = tempRoot
	})

	afterEach(() => {
		delete process.env.ANTIGRAVITY_BRAIN_DIR
		delete process.env.CLAUDE_PROJECTS_DIR
		vi.restoreAllMocks()
		rmSync(tempRoot, { recursive: true, force: true })
	})

	describe('topic column width alignment', () => {
		it('exports TOPIC_COLUMN_WIDTH = 34 and truncates long titles with ellipsis within display bounds', () => {
			expect(TOPIC_COLUMN_WIDTH).toBe(34)

			const longTitle = 'Refactor datatable virtualization pipeline across client and server providers'
			const truncated = truncateTopic(longTitle)
			expect(truncated.endsWith('…')).toBe(true)
			expect(getDisplayWidth(truncated)).toBe(TOPIC_COLUMN_WIDTH)

			const wideTitle = '🚀🔥✨🌟💡🎯🎨🎭🎪🎢🎡🎠🏗🏭🏢🏬🏣🏤🏥🏦🏨🏪🏫 love wide glyphs'
			const wideTruncated = truncateTopic(wideTitle)
			expect(wideTruncated.endsWith('…')).toBe(true)
			expect(getDisplayWidth(wideTruncated)).toBeLessThanOrEqual(TOPIC_COLUMN_WIDTH)
			expect(getDisplayWidth(padTopicEnd(wideTitle))).toBe(TOPIC_COLUMN_WIDTH)
		})

		it('preserves short titles without adding ellipsis and aligns every row in renderConversationListView', () => {
			const shortTitle = 'Fix modal focus trap'
			expect(truncateTopic(shortTitle)).toBe(shortTitle)
			expect(getDisplayWidth(padTopicEnd(shortTitle))).toBe(TOPIC_COLUMN_WIDTH)

			const { convDir: dir1 } = writeAntigravitySession(tempRoot, '11111111-aaaa', [
				{
					step_index: 0,
					type: 'USER_INPUT',
					created_at: '2026-11-29T10:00:00Z',
					content: '<USER_REQUEST>Short prompt in /Desktop/projects/KatluxShowcase</USER_REQUEST>'
				}
			])
			const { convDir: dir2 } = writeAntigravitySession(tempRoot, '22222222-bbbb', [
				{
					step_index: 0,
					type: 'USER_INPUT',
					created_at: '2026-11-29T11:00:00Z',
					content: '<USER_REQUEST>Very long prompt exceeding thirty four characters in /Desktop/projects/KatluxShowcase</USER_REQUEST>'
				}
			])

			const p1 = getConversationPreviewFast(dir1)
			const p2 = getConversationPreviewFast(dir2)
			expect(getDisplayWidth(p1.title)).toBeLessThanOrEqual(TOPIC_COLUMN_WIDTH)
			expect(getDisplayWidth(p2.title)).toBe(TOPIC_COLUMN_WIDTH)
			expect(p2.title.endsWith('…')).toBe(true)

			const logs: string[] = []
			vi.spyOn(console, 'log').mockImplementation((...args) => {
				logs.push(stripAnsi(args.join(' ')))
			})

			const now = new Date('2026-11-29T12:00:00Z')
			renderConversationListView({
				filteredConversations: [
					{ id: '11111111-aaaa', originalIndex: 1, weekKey: '2026-W48', lastActive: now, createdAt: now, preview: p1 },
					{ id: '22222222-bbbb', originalIndex: 2, weekKey: '2026-W48', lastActive: now, createdAt: now, preview: p2 },
					{
						id: '33333333-cccc',
						originalIndex: 3,
						weekKey: '2026-W48',
						lastActive: now,
						createdAt: now,
						preview: { ...p2, title: 'Unbounded caller title string that exceeds thirty four columns significantly' }
					}
				],
				projectFilter: '',
				searchQuery: '',
				page: 1,
				limit: 10
			})

			const rowLines = logs.filter(line => /^\s+[123]\s+/.test(line))
			expect(rowLines).toHaveLength(3)
			const lineWidths = rowLines.map(l => getDisplayWidth(l))
			expect(lineWidths[0]).toBe(lineWidths[1])
			expect(lineWidths[1]).toBe(lineWidths[2])
		})
	})

	describe('file-mention and wrapper topic normalization', () => {
		it('replaces @[path] mentions with @basename, strips <USER_REQUEST> wrappers, and collapses whitespace', () => {
			const raw = '<USER_REQUEST>\n  @[/home/dev/Desktop/projects/KatluxShowcase/docs/theming-architecture.md]\n\tAnd @[C:\\repo\\packages\\ui\\KButton.vue]   please   audit\n</USER_REQUEST>\n<ADDITIONAL_METADATA>ignored</ADDITIONAL_METADATA>'
			expect(normalizePromptTitle(raw)).toBe('@theming-architecture.md And @KButton.vue please audit')

			const leakedUnclosed = '<USER_REQUEST>\\n@[/abs/path/to/guide.md]   Check   spacing'
			expect(normalizePromptTitle(leakedUnclosed)).toBe('@guide.md Check spacing')
		})

		it('applies normalized titles consistently across preview list, detail view, and IDE adapters while keeping normal prompts intact', () => {
			expect(normalizePromptTitle('Standard prompt for @team without brackets')).toBe(
				'Standard prompt for @team without brackets'
			)

			const { convDir } = writeAntigravitySession(tempRoot, 'conv-mention', [
				{
					step_index: 0,
					type: 'USER_INPUT',
					created_at: '2026-11-29T14:00:00Z',
					content: '<USER_REQUEST>\n@[/home/dev/Desktop/projects/KatluxShowcase/specs/datatable-virtual-scroll.md]   Verify   row heights\n</USER_REQUEST>'
				}
			])

			const preview = getConversationPreviewFast(convDir)
			expect(preview.fullTitle).toBe('@datatable-virtual-scroll.md Verify row heights')
			expect(preview.title).toBe(truncateTopic('@datatable-virtual-scroll.md Verify row heights'))

			const steps = parseTranscript(convDir)
			const analyzed = analyzeSession(steps, 'conv-mention', new Date('2026-11-29T14:05:00Z'), preview.project)
			expect(analyzed.sessionTitle).toBe('@datatable-virtual-scroll.md Verify row heights')

			const claudeRoot = mkdtempSync(join(tmpdir(), 'ai-tokens-claude-mention-'))
			try {
				const projDir = join(claudeRoot, '-home-dev-projects-KatluxShowcase')
				mkdirSync(projDir, { recursive: true })
				const claudeFile = join(projDir, 'claude-1.jsonl')
				writeFileSync(
					claudeFile,
					JSON.stringify({
						type: 'user',
						timestamp: '2026-11-29T14:00:00Z',
						message: { role: 'user', content: '@[/home/dev/projects/KatluxShowcase/README.md]   Summarize   setup' }
					}) + '\n',
					'utf8'
				)
				const claudePreview = claudeCodeAdapter.getConversationPreviewFast(claudeFile)
				expect(claudePreview.fullTitle).toBe('@README.md Summarize setup')
			} finally {
				rmSync(claudeRoot, { recursive: true, force: true })
			}
		})
	})

	describe('conversation createdAt extraction and clamping', () => {
		it('extracts start timestamp from line 1 of transcript even when directory mtime is modified later', () => {
			const { convDir, transcriptFile } = writeAntigravitySession(tempRoot, 'conv-started', [
				{
					step_index: 0,
					type: 'USER_INPUT',
					created_at: '2026-11-20T08:30:00Z',
					content: '<USER_REQUEST>Initial prompt</USER_REQUEST>'
				},
				{
					step_index: 1,
					type: 'PLANNER_RESPONSE',
					created_at: '2026-11-20T08:45:00Z',
					content: 'Completed task.'
				}
			])

			const lastActiveDate = new Date('2026-11-20T08:45:00Z')
			const laterArtifactDirMtime = new Date('2026-11-28T19:00:00Z')
			utimesSync(transcriptFile, lastActiveDate, lastActiveDate)
			utimesSync(convDir, laterArtifactDirMtime, laterArtifactDirMtime)

			const conversations = getConversations()
			expect(conversations).toHaveLength(1)
			expect(conversations[0].createdAt.toISOString()).toBe('2026-11-20T08:30:00.000Z')
			expect(conversations[0].lastActive.toISOString()).toBe('2026-11-20T08:45:00.000Z')
			expect(conversations[0].createdAt.getTime()).toBeLessThanOrEqual(conversations[0].lastActive.getTime())
		})

		it('clamps createdAt <= lastActive when transcript timestamp or directory fallback exceeds lastActive', () => {
			const { convDir, transcriptFile } = writeAntigravitySession(tempRoot, 'conv-clamped', [
				{
					step_index: 0,
					type: 'USER_INPUT',
					created_at: '2026-11-30T12:00:00Z',
					content: 'Clock skew step'
				}
			])
			const olderTranscriptMtime = new Date('2026-11-25T09:00:00Z')
			utimesSync(transcriptFile, olderTranscriptMtime, olderTranscriptMtime)
			utimesSync(convDir, new Date('2026-11-29T09:00:00Z'), new Date('2026-11-29T09:00:00Z'))

			const noTimestampDir = join(tempRoot, 'conv-no-ts')
			const noTsLogs = join(noTimestampDir, '.system_generated', 'logs')
			mkdirSync(noTsLogs, { recursive: true })
			const noTsFile = join(noTsLogs, 'transcript.jsonl')
			writeFileSync(noTsFile, JSON.stringify({ step_index: 0, type: 'USER_INPUT', content: 'No timestamp field' }) + '\n', 'utf8')
			utimesSync(noTsFile, olderTranscriptMtime, olderTranscriptMtime)

			const conversations = getConversations()
			expect(conversations).toHaveLength(2)
			for (const conv of conversations) {
				expect(conv.createdAt.getTime()).toBeLessThanOrEqual(conv.lastActive.getTime())
			}
		})
	})

	describe('full-file case-insensitive search beyond 16KB', () => {
		it('matches keywords past 16KB, across chunk boundaries, and in transcripts larger than 512KB', () => {
			const fillerStep = (idx: number) => ({
				step_index: idx,
				type: 'GENERIC',
				created_at: '2026-11-29T10:00:00Z',
				content: `Filler output block ${idx}: ` + 'x'.repeat(2400)
			})

			// ~30KB transcript with target needle placed at the very end
			const mediumSteps = [
				{ step_index: 0, type: 'USER_INPUT', content: '<USER_REQUEST>Investigate rendering</USER_REQUEST>' },
				...Array.from({ length: 12 }, (_, i) => fillerStep(i + 1)),
				{ step_index: 13, type: 'PLANNER_RESPONSE', content: 'Resolved DeepQuantumSentinelMarker issue cleanly.' }
			]
			const { convDir: mediumDir } = writeAntigravitySession(tempRoot, 'conv-deep-30k', mediumSteps, true)

			expect(getConversationPreviewFast(mediumDir, 'DeepQuantumSentinelMarker').matchesSearch).toBe(true)
			expect(getConversationPreviewFast(mediumDir, 'deepquantumsentinelmarker').matchesSearch).toBe(true)
			expect(getConversationPreviewFast(mediumDir, 'NonExistentKeywordXYZ').matchesSearch).toBe(false)
			expect(getConversationPreviewFast(mediumDir, '').matchesSearch).toBe(false)

			// >550KB transcript exercising streaming searchTranscriptFd beyond EXACT_PARSE_MAX_BYTES
			// Also place a boundary keyword right across the 16384-byte header boundary
			const exactBoundaryPrefix = 'a'.repeat(16300)
			const largeSteps = [
				{
					step_index: 0,
					type: 'USER_INPUT',
					content: `<USER_REQUEST>${exactBoundaryPrefix} BoundaryStraddleTokenAlpha end</USER_REQUEST>`
				},
				...Array.from({ length: 230 }, (_, i) => fillerStep(i + 1)),
				{
					step_index: 231,
					type: 'PLANNER_RESPONSE',
					content: 'Tail marker UltraDeepTailMarkerOmega located after 550KB.'
				}
			]
			const { convDir: largeDir } = writeAntigravitySession(tempRoot, 'conv-deep-600k', largeSteps, true)

			expect(getConversationPreviewFast(largeDir, 'BoundaryStraddleTokenAlpha').matchesSearch).toBe(true)
			expect(getConversationPreviewFast(largeDir, 'UltraDeepTailMarkerOmega').matchesSearch).toBe(true)
			expect(getConversationPreviewFast(largeDir, 'MissingTailNeedle999').matchesSearch).toBe(false)
		})
	})

	describe('session count reconciliation in weekly report', () => {
		it('reconciles analyzed tasks, empty transcripts, trivial sessions, and project filters in terminal and markdown headers', () => {
			const makeSteps = (count: number, project = 'KatluxShowcase') =>
				Array.from({ length: count }, (_, idx) => ({
					step_index: idx,
					type: idx === 0 ? 'USER_INPUT' : 'PLANNER_RESPONSE',
					created_at: '2026-11-29T10:00:00Z',
					content: idx === 0
						? `<USER_REQUEST>Work in /Desktop/projects/${project}</USER_REQUEST>`
						: `Response step ${idx}`
				}))

			// 2 real sessions (>=6 steps) in KatluxShowcase
			writeAntigravitySession(tempRoot, 'real-1', makeSteps(7, 'KatluxShowcase'))
			writeAntigravitySession(tempRoot, 'real-2', makeSteps(8, 'KatluxShowcase'))
			// 1 trivial session (<6 steps) in same week
			writeAntigravitySession(tempRoot, 'trivial-1', makeSteps(2, 'KatluxShowcase'))
			// 2 empty conversation directories (one missing transcript, one 0-byte)
			mkdirSync(join(tempRoot, 'empty-missing'), { recursive: true })
			const emptyZeroLogs = join(tempRoot, 'empty-zero', '.system_generated', 'logs')
			mkdirSync(emptyZeroLogs, { recursive: true })
			writeFileSync(join(emptyZeroLogs, 'transcript.jsonl'), '', 'utf8')
			// 1 real session in another project
			writeAntigravitySession(tempRoot, 'other-proj-1', makeSteps(6, 'OtherToolkit'))

			const termLogs: string[] = []
			vi.spyOn(console, 'log').mockImplementation((...args) => {
				termLogs.push(stripAnsi(args.join(' ')))
			})

			generateWeekReport({ adapter: antigravityAdapter })
			const fullTerm = termLogs.join('\n')
			// Total = 6: 3 analyzed (real-1, real-2, other-proj-1), 2 empty, 1 trivial skipped -> 3 + 2 + 1 = 6
			expect(fullTerm).toContain('3 sessions analyzed of 6 total conversations (2 empty, 1 trivial skipped)')

			termLogs.length = 0
			generateWeekReport({ projectFilter: 'KatluxShowcase', asMarkdown: true, adapter: antigravityAdapter })
			const fullMd = termLogs.join('\n')
			// Filtered to KatluxShowcase: 2 analyzed of 6 total (2 empty, 1 trivial skipped, 1 other projects) -> 2 + 2 + 1 + 1 = 6
			// Note: empty transcripts have Unknown project so 3 other projects (empty-missing, empty-zero, other-proj-1) -> 2 + 0 + 1 + 3 = 6
			expect(fullMd).toContain('2 sessions analyzed of 6 total conversations (0 empty, 1 trivial skipped, 3 other projects)')
		})

		it('reports 0 empty and 0 trivial skipped when every conversation is a complete multi-step session', () => {
			const steps = Array.from({ length: 6 }, (_, idx) => ({
				step_index: idx,
				type: idx === 0 ? 'USER_INPUT' : 'PLANNER_RESPONSE',
				created_at: '2026-11-29T10:00:00Z',
				content: idx === 0 ? '<USER_REQUEST>Clean run in /Desktop/projects/KatluxShowcase</USER_REQUEST>' : `Step ${idx}`
			}))
			writeAntigravitySession(tempRoot, 'clean-1', steps)
			writeAntigravitySession(tempRoot, 'clean-2', steps)

			const logs: string[] = []
			vi.spyOn(console, 'log').mockImplementation((...args) => {
				logs.push(stripAnsi(args.join(' ')))
			})
			generateWeekReport({ adapter: antigravityAdapter })
			expect(logs.join('\n')).toContain('2 sessions analyzed of 2 total conversations (0 empty, 0 trivial skipped)')
		})
	})

	describe('token estimate consistency between list and detail views', () => {
		it('matches detail totalTokens identically for normal conversations and within 5% for >512KB conversations', () => {
			// Realistic session with JSON metadata, escaped newlines, box-drawing chars, thinking, and tool_calls
			const realisticSteps = [
				{
					step_index: 0,
					source: 'USER_EXPLICIT',
					type: 'USER_INPUT',
					status: 'DONE',
					created_at: '2026-11-29T16:19:23Z',
					content: '<USER_REQUEST>\nCheck our tokens script.\nnpm run ai:tokens\n</USER_REQUEST>'
				},
				{
					step_index: 1,
					source: 'MODEL',
					type: 'PLANNER_RESPONSE',
					status: 'DONE',
					created_at: '2026-11-29T16:19:24Z',
					model: 'claude-opus-5-5-medium',
					input_tokens: 23061,
					cache_read_tokens: 0,
					output_tokens: 399,
					thinking: 'Inspecting token scripts and verifying output columns.\n',
					tool_calls: [{ name: 'run_command', args: { CommandLine: 'npm run ai:tokens', WaitMsBeforeAsync: '5000' } }]
				},
				{
					step_index: 2,
					source: 'MODEL',
					type: 'GENERIC',
					status: 'DONE',
					created_at: '2026-11-29T16:19:28Z',
					content: '╭────────────────────────╮\r\n│ AI CONVERSATION LOG    │\r\n╰────────────────────────╯\r\n' + 'line output\n'.repeat(120)
				},
				{
					step_index: 3,
					source: 'MODEL',
					type: 'PLANNER_RESPONSE',
					status: 'DONE',
					created_at: '2026-11-29T16:19:32Z',
					thinking: 'Summarizing findings.',
					content: 'All checks inspected.'
				}
			]

			const { convDir: smallDir } = writeAntigravitySession(tempRoot, 'conv-realistic-small', realisticSteps, true)
			const smallPreview = getConversationPreviewFast(smallDir)
			const smallParsed = parseTranscript(smallDir)
			const smallDetail = analyzeSession(smallParsed, 'conv-realistic-small', new Date(), smallPreview.project)

			expect(smallPreview.estimatedTokens).toBe(smallDetail.totalTokens)
			expect(smallPreview.stepsCount).toBe(smallDetail.totalSteps)

			// Large >550KB session exercising stratified 3-window calibration
			const largeSteps = Array.from({ length: 220 }, (_, i) => ({
				step_index: i,
				source: i % 2 === 0 ? 'MODEL' : 'USER_EXPLICIT',
				type: i === 0 ? 'USER_INPUT' : (i % 2 === 0 ? 'GENERIC' : 'PLANNER_RESPONSE'),
				status: 'DONE',
				created_at: '2026-11-29T16:20:00Z',
				thinking: i % 2 === 1 ? 'Analyzing module boundaries and token counts.\n' : undefined,
				content: `Step ${i} output:\n` + '╭──────╮\n│ row  │\n╰──────╯\n'.repeat(95)
			}))
			const { convDir: largeDir } = writeAntigravitySession(tempRoot, 'conv-realistic-large', largeSteps, true)

			const startMs = performance.now()
			const largePreview = getConversationPreviewFast(largeDir)
			const elapsedMs = performance.now() - startMs
			const largeDetail = analyzeSession(parseTranscript(largeDir), 'conv-realistic-large', new Date(), largePreview.project)

			const relativeDiff = Math.abs(largePreview.estimatedTokens - largeDetail.totalTokens) / largeDetail.totalTokens
			expect(relativeDiff).toBeLessThan(0.05)
			expect(elapsedMs).toBeLessThan(250)
		})
	})

	describe('brain and .system_generated artifact exclusion from file frequency stats', () => {
		it('excludes /.system_generated/ and /.gemini/antigravity/brain/ paths while counting workspace and config files', () => {
			expect(isInternalArtifactPath('/home/dev/.gemini/antigravity/brain/abc-123/.system_generated/steps/4/output.txt')).toBe(true)
			expect(isInternalArtifactPath('/home/dev/.gemini/antigravity/brain/abc-123/walkthrough.md')).toBe(true)
			expect(isInternalArtifactPath('file:///home/dev/.gemini/antigravity-ide/brain/abc-123/plan.md')).toBe(true)
			expect(isInternalArtifactPath('.system_generated/logs/transcript.jsonl')).toBe(true)

			expect(isInternalArtifactPath('/home/dev/Desktop/projects/KatluxShowcase/packages/katlux-toolkit/src/KModal.vue')).toBe(false)
			expect(isInternalArtifactPath('/home/dev/.gemini/antigravity/mcp/katlux/instructions.md')).toBe(false)

			const steps = [
				{
					step_index: 0,
					type: 'USER_INPUT',
					created_at: '2026-11-29T10:00:00Z',
					content: '<USER_REQUEST>Audit KModal in /Desktop/projects/KatluxShowcase</USER_REQUEST>'
				},
				{
					step_index: 1,
					type: 'PLANNER_RESPONSE',
					created_at: '2026-11-29T10:01:00Z',
					tool_calls: [
						{ name: 'read_file', args: { Path: '/home/dev/.gemini/antigravity/brain/sess-1/.system_generated/steps/2/output.txt' } },
						{ name: 'read_file', args: { Path: '/home/dev/.gemini/antigravity/brain/sess-1/task.md' } },
						{ name: 'read_file', args: { Path: '/home/dev/Desktop/projects/KatluxShowcase/packages/katlux-toolkit/src/KModal.vue' } },
						{ name: 'edit_file', args: { Path: '/home/dev/.gemini/antigravity/brain/sess-1/walkthrough.md' } },
						{ name: 'edit_file', args: { Path: '/home/dev/Desktop/projects/KatluxShowcase/packages/katlux-toolkit/src/KModal.vue' } }
					]
				},
				{ step_index: 2, type: 'GENERIC', content: 'ok' },
				{ step_index: 3, type: 'GENERIC', content: 'ok' },
				{ step_index: 4, type: 'GENERIC', content: 'ok' },
				{ step_index: 5, type: 'GENERIC', content: 'ok' }
			]

			const { convDir } = writeAntigravitySession(tempRoot, 'conv-file-filter', steps)
			const allConvs = getConversations()

			const logs: string[] = []
			vi.spyOn(console, 'log').mockImplementation((...args) => {
				logs.push(stripAnsi(args.join(' ')))
			})

			renderSingleConversationDetailView(allConvs[0], allConvs, false, antigravityAdapter)
			const detailOutput = logs.join('\n')
			expect(detailOutput).toContain('KModal.vue (1x)')
			expect(detailOutput).not.toContain('output.txt')
			expect(detailOutput).not.toContain('task.md')
			expect(detailOutput).not.toContain('walkthrough.md')

			logs.length = 0
			generateWeekReport({ adapter: antigravityAdapter })
			const reportOutput = logs.join('\n')
			expect(reportOutput).toContain('KModal.vue (1x)')
			expect(reportOutput).not.toContain('output.txt')
			expect(reportOutput).not.toContain('task.md')
			expect(reportOutput).not.toContain('walkthrough.md')
		})
	})
})
