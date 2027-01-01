import type { INuxtAppWithTemplateResolver, TemplateMetadata } from '@katlux/toolkit/types'
import { PresetResolver, usePresetResolver } from './PresetResolver'
import { getKatluxBridgeFn } from '../composables/useKatluxContext'

export type { TemplateMetadata } from '@katlux/toolkit/types'

export class TemplateResolver extends PresetResolver {
	public resolveTemplate(componentName: string): TemplateMetadata {
		const presetMeta = this.resolvePreset(componentName)
		const templateName = Array.isArray(presetMeta.presetName)
			? (presetMeta.presetName[0] || 'default')
			: (presetMeta.presetName || 'default')
		return {
			componentName: presetMeta.componentName,
			templateName,
			hasCustomTemplate: presetMeta.hasCustomPreset,
			hasCustomStyles: presetMeta.hasCustomStyles,
			templatePath: presetMeta.presetPath,
			stylesPath: presetMeta.stylesPath
		}
	}

	public setActiveTemplate(templateName: string | string[]): void {
		this.setActivePreset(templateName)
	}
}

export function useTemplateResolver(): TemplateResolver {
	try {
		const useNuxtAppFn = getKatluxBridgeFn('useNuxtApp')
		const nuxtApp = useNuxtAppFn ? useNuxtAppFn() : null
		const existingResolver = (nuxtApp as unknown as INuxtAppWithTemplateResolver<TemplateResolver>)?.$templateResolver
		if (existingResolver) {
			return existingResolver
		}
		const nuxtPresetResolver = usePresetResolver()
		const tr = new TemplateResolver()
		if (nuxtPresetResolver) {
			tr.setActivePreset(nuxtPresetResolver.getActivePreset())
		}
		if (nuxtApp?.provide) {
			nuxtApp.provide('templateResolver', tr)
		}
		return tr
	} catch {
		// Fallback for non-Nuxt/test environments
	}
	return new TemplateResolver()
}
