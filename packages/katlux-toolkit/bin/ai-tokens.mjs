#!/usr/bin/env node
/**
 * packages/katlux-toolkit/bin/ai-tokens.mjs
 * Dynamic Week-by-Week Token Usage Analyzer, Project-by-Project Filter,
 * and Efficiency Reporter for AI coding assistant sessions (Antigravity IDE transcripts).
 */

import { realpathSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { runAiTokensCli } from './ai-tokens/cliViews.mjs'

export {
	estimateTokens,
	formatTokens,
	formatBytes,
	formatDateTime,
	getWeekKey,
	getWeekDateRange,
	TOPIC_COLUMN_WIDTH,
	getDisplayWidth,
	truncateTopic,
	padTopicEnd,
	normalizePromptTitle
} from './ai-tokens/formatAndDates.mjs'
export {
	getConversationPreviewFast,
	getConversations,
	parseTranscript,
	analyzeSession,
	resolveStepContent,
	resolveStepContentParts,
	estimateTranscriptTokens,
	isInternalArtifactPath,
	extractTranscriptStartTime,
	resolveConversationCreatedAt
} from './ai-tokens/transcriptParser.mjs'
export {
	listDetectedProjects,
	generateWeekReport,
	buildComparisonMetrics,
	generateComparisonReport
} from './ai-tokens/reportGenerator.mjs'
export {
	getIdeAdapter,
	SUPPORTED_IDES,
	antigravityAdapter,
	claudeCodeAdapter,
	cursorAdapter,
	codexAdapter
} from './ai-tokens/adapters/index.mjs'
export {
	parseIdeArg,
	parseCompareArgs,
	resolveSessionForCompare,
	renderComparisonView,
	renderConversationListView,
	renderSingleConversationDetailView
} from './ai-tokens/cliViews.mjs'

const isDirectExecution = () => {
	if (!process.argv[1]) return false
	try {
		return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))
	} catch {
		return false
	}
}

if (isDirectExecution()) {
	runAiTokensCli(process.argv.slice(2))
}
