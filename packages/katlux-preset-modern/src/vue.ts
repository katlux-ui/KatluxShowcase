import type { IKatluxVuePreset } from '@katlux/toolkit/types'
import { modernComponentLoaders } from './runtime/loaders'

/**
 * Standalone Vue 3 descriptor for `@katlux/preset-modern`.
 * Pass to `createKatlux({ presets: [modern()] })`.
 */
export function modern(): IKatluxVuePreset {
	return {
		name: 'modern',
		loaders: modernComponentLoaders
	}
}

export default modern
