import { PresetResolver, usePresetResolver, type PresetMetadata } from './PresetResolver'
import { useNuxtApp } from '#app'

export interface TemplateMetadata {
	componentName: string
	templateName: string | string[]
	hasCustomTemplate: boolean
	hasCustomStyles: boolean
	templatePath?: string
	stylesPath?: string
}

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
		const nuxtApp = useNuxtApp()
		if ((nuxtApp as any)?.$templateResolver) {
			return (nuxtApp as any).$templateResolver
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
