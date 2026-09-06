import { PresetResolver, usePresetResolver, type PresetMetadata } from './PresetResolver'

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
		const nuxtPresetResolver = usePresetResolver()
		if (nuxtPresetResolver) {
			if (nuxtPresetResolver instanceof TemplateResolver) {
				return nuxtPresetResolver
			}
			// Wrap existing preset resolver
			const tr = new TemplateResolver()
			return tr
		}
	} catch {
		// Fallback for non-Nuxt/test environments
	}
	return new TemplateResolver()
}
