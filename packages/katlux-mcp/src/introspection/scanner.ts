/**
 * Workspace scanner & lazy external type declaration extractor facade for Katlux MCP introspection.
 * Delegates to domain-specific submodules in `./scanner/`.
 */

export {
	EXCLUDED_DIRS,
	DEFAULT_WALK_MAX_FILES,
	DEFAULT_WALK_TIMEOUT_MS,
	isInspectableSourceFile,
	walkProjectWorkspace,
	type IWalkOptions,
	type IWalkResult
} from './scanner/fileClassifier.js'

export {
	parseSemver,
	compareSemver,
	parsePackageGate,
	evaluatePackageGate,
	resolveInstalledPackageVersion,
	extractAnnotations
} from './scanner/packageGates.js'

export { extractBasicFileFacts } from './scanner/factExtractor.js'

export {
	resolveExternalTypeDeclaration,
	escapeRegExp,
	parseTypeDeclarationFromDts
} from './scanner/externalTypes.js'
