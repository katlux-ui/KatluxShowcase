import type { IKatluxVuePreset } from '@katlux/toolkit/types'

export type { IKatluxVuePreset }

/**
 * Vue runtime descriptor for `@katlux/preset-flat`.
 */
export function flat(): IKatluxVuePreset {
	return {
		name: 'flat',
		loaders: {}
	}
}

export default flat
