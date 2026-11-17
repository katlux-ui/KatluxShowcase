/**
 * Handler for 'slice' scope (bidirectional cross-stack inspection).
 */

import { collectSliceData } from './sliceCollector.js'
import { renderSliceOutput } from './sliceRenderer.js'
import type { IWorkspaceIndex } from '../../introspection/types.js'

export function handleSlice(
	index: IWorkspaceIndex,
	target: string,
	includeCode: boolean,
	includeGit: boolean,
	_limit: number = 30,
	format: 'text' | 'json' = 'text'
): string {
	const collected = collectSliceData(index, target)
	if (!collected) {
		return `No project items matched slice target: "${target}".`
	}
	return renderSliceOutput(index, collected, includeCode, includeGit, format)
}

