import type { IKatluxVuePreset } from '@katlux/toolkit/types'

/**
 * Standalone Vue 3 descriptor for `@katlux/preset-dark`.
 * Pass to `createKatlux({ presets: [dark()] })`.
 */
export function dark(): IKatluxVuePreset {
	return {
		name: 'dark',
		loaders: {}
	}
}

export default dark
