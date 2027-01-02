import type { IKatluxVuePreset } from '@katlux/toolkit/types'
import { glassmorphicComponentLoaders } from './runtime/loaders'

export type { IKatluxVuePreset }

/**
 * Vue runtime descriptor for `@katlux/preset-glassmorphic`.
 */
export function glassmorphic(): IKatluxVuePreset {
	return {
		name: 'glassmorphic',
		loaders: glassmorphicComponentLoaders
	}
}

export default glassmorphic
