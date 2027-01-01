import type { IKatluxVuePreset } from '@katlux/toolkit/types'
import { oldSchoolComponentLoaders } from './runtime/loaders'

export type { IKatluxVuePreset }

/**
 * Vue runtime descriptor for `@katlux/preset-old-school`.
 */
export function oldSchool(): IKatluxVuePreset {
	return {
		name: 'old-school',
		loaders: oldSchoolComponentLoaders
	}
}

export default oldSchool
