import { describe, it, expect } from 'vitest'
import { defaultKatluxTranslations } from './useKatluxI18n'

describe('useKatluxI18n defaults', () => {
	it('has required fallback keys defined in defaultKatluxTranslations', () => {
		expect(defaultKatluxTranslations['Dismiss']).toBe('Dismiss')
		expect(defaultKatluxTranslations['No result']).toBe('No result')
		expect(defaultKatluxTranslations['Select an action']).toBe('Select an action')
		expect(defaultKatluxTranslations['Selected {count} items']).toBe('Selected {count} items')
	})
})
