import type { IMcpToolResult } from '../types/index.js'

export interface IConfigSectionSpec {
	id: 'presets' | 'providers'
	appConfigKey: string
	description: string
	fields: Record<string, string>
	example: Record<string, unknown>
}

/**
 * Individual section configs registered into the global `app.config.ts` schema
 * to avoid duplicating configuration definitions across sections.
 */
export const PROJECT_CONFIG_SECTIONS: Record<'presets' | 'providers', IConfigSectionSpec> = {
	presets: {
		id: 'presets',
		appConfigKey: 'katluxToolkit',
		description: 'Preset selection and available preset list registered in global app.config.ts.',
		fields: {
			activePreset: 'string | string[] — Active preset name or priority stack (e.g. ["dark", "modern"])',
			presetList: 'Array<{ name: string; value: string | string[] }> — Available presets for runtime switching'
		},
		example: {
			presetList: [
				{ name: 'Default', value: 'default' },
				{ name: 'Modern', value: 'modern' },
				{ name: 'Dark', value: 'dark' }
			],
			activePreset: 'default'
		}
	},
	providers: {
		id: 'providers',
		appConfigKey: 'katluxProviders',
		description:
			'Project-level DataProvider defaults registered in global app.config.ts (or via setGlobalDataProviderConfig).',
		fields: {
			locale:
				'string — Project-level default locale for ADataProvider (Tier 2: instance locale -> project config -> $i18n.locale -> undefined)'
		},
		example: {
			locale: 'en-US'
		}
	}
}

export function getGlobalAppConfig(): Record<string, unknown> {
	const appConfig: Record<string, unknown> = {}
	for (const section of Object.values(PROJECT_CONFIG_SECTIONS)) {
		appConfig[section.appConfigKey] = section.example
	}
	return appConfig
}

export function handleGetConfig(target: string, format: 'text' | 'json' = 'text'): IMcpToolResult {
	const normalized = target.trim().toLowerCase()

	let payload: Record<string, unknown>
	let text: string

	if (normalized === 'presets' || normalized === 'preset') {
		const section = PROJECT_CONFIG_SECTIONS.presets
		payload = { section: section.id, registeredIn: 'app.config.ts', ...section }
		text = [
			`[config] ${section.id} (registered in global app.config.ts -> ${section.appConfigKey})`,
			section.description,
			'Fields:',
			...Object.entries(section.fields).map(([k, v]) => `  - ${k}: ${v}`),
			`Example:\n${JSON.stringify({ [section.appConfigKey]: section.example }, null, 2)}`
		].join('\n')
	} else if (normalized === 'providers' || normalized === 'provider') {
		const section = PROJECT_CONFIG_SECTIONS.providers
		payload = { section: section.id, registeredIn: 'app.config.ts', ...section }
		text = [
			`[config] ${section.id} (registered in global app.config.ts -> ${section.appConfigKey})`,
			section.description,
			'Fields:',
			...Object.entries(section.fields).map(([k, v]) => `  - ${k}: ${v}`),
			`Example:\n${JSON.stringify({ [section.appConfigKey]: section.example }, null, 2)}`
		].join('\n')
	} else {
		const appConfig = getGlobalAppConfig()
		payload = {
			projectConfiguration: {
				'nuxt.config.ts': {
					modules: ['@katlux/toolkit'],
					katluxToolkit: { autoAiReference: false },
					runtimeConfig: { public: { katluxToolkit: { template: 'default', templatesDir: '~/templates' } } }
				},
				'app.config.ts': appConfig,
				registeredSections: Object.keys(PROJECT_CONFIG_SECTIONS)
			}
		}
		text = [
			'[config] project (global Katlux project configuration)',
			'Registered app.config.ts sections: ' + Object.keys(PROJECT_CONFIG_SECTIONS).join(', '),
			'app.config.ts:',
			JSON.stringify(appConfig, null, 2),
			'nuxt.config.ts:',
			JSON.stringify(
				{
					modules: ['@katlux/toolkit'],
					katluxToolkit: { autoAiReference: false },
					runtimeConfig: { public: { katluxToolkit: { template: 'default', templatesDir: '~/templates' } } }
				},
				null,
				2
			)
		].join('\n')
	}

	return {
		content: [{ type: 'text', text: format === 'json' ? JSON.stringify(payload, null, 2) : text }]
	}
}

