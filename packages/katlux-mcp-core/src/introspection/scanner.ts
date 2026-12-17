/**
 * Workspace scanner & lazy external type declaration extractor facade.
 */

export {
	EXCLUDED_DIRS,
	DEFAULT_WALK_MAX_FILES,
	DEFAULT_WALK_TIMEOUT_MS,
	isInspectableSourceFile,
	isLocaleFilePath,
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

export { extractBasicFileFacts, resolveImportSource } from './scanner/factExtractor.js'
export {
	extractExternalPackageName,
	isWorkspaceManifestPath,
	parsePackageManifest
} from './scanner/packageManifest.js'
export {
	getWorkspaceImportResolver,
	clearImportResolverCache,
	stripJsonCommentsAndTrailingCommas,
	type IWorkspaceImportResolver
} from './scanner/importResolver.js'

export {
	resolveExternalTypeDeclaration,
	escapeRegExp,
	parseTypeDeclarationFromDts
} from './scanner/externalTypes.js'

