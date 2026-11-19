import { BRAIN_DIR } from '../formatAndDates.mjs'
import {
	analyzeSession,
	getConversationPreviewFast,
	getConversations,
	parseTranscript
} from '../transcriptParser.mjs'

/**
 * Antigravity IDE transcript adapter.
 * Wraps the default transcriptParser functions for backward compatibility.
 */
export const antigravityAdapter = {
	name: 'antigravity',
	displayName: 'Antigravity',
	emptyMessage: `No conversations found in ${BRAIN_DIR}`,
	getConversations,
	getConversationPreviewFast,
	parseTranscript,
	analyzeSession
}

