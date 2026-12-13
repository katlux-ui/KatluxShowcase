import { describe, it, expect } from 'vitest'
import { useKGridLogic } from '#toolkit/components/KGrid/KGrid.logic'

describe('KGrid Logic', () => {
	it('defaults to direction-row and wrap', () => {
		const { classes } = useKGridLogic({ direction: 'row', wrap: 'wrap' })
		expect(classes.value).toContain('direction-row')
		expect(classes.value).toContain('wrap')
	})

	it('adds direction-column class', () => {
		const { classes } = useKGridLogic({ direction: 'column' })
		expect(classes.value).toContain('direction-column')
	})

	it('adds nowrap class', () => {
		const { classes } = useKGridLogic({ wrap: 'nowrap' })
		expect(classes.value).toContain('nowrap')
	})

	it('adds flex-child class when flexChild is true', () => {
		const { classes } = useKGridLogic({ flexChild: true })
		expect(classes.value).toContain('flex-child')
	})

	it('does not add flex-child class when flexChild is false', () => {
		const { classes } = useKGridLogic({ flexChild: false })
		expect(classes.value).not.toContain('flex-child')
	})

	it('adds correct align class for each value', () => {
		const alignMap: Record<string, string> = {
			start: 'flex-align-start',
			center: 'flex-align-center',
			end: 'flex-align-end',
			baseline: 'flex-align-baseline',
			stretch: 'flex-align-stretch',
		}
		for (const [align, cls] of Object.entries(alignMap)) {
			const { classes } = useKGridLogic({ align: align as any })
			expect(classes.value).toContain(cls)
		}
	})

	it('adds correct justify class for each value', () => {
		const justifyMap: Record<string, string> = {
			start: 'justify-start',
			center: 'justify-center',
			end: 'justify-end',
			'space-between': 'justify-between',
			around: 'justify-around',
			evenly: 'justify-evenly',
		}
		for (const [justify, cls] of Object.entries(justifyMap)) {
			const { classes } = useKGridLogic({ justify: justify as any })
			expect(classes.value).toContain(cls)
		}
	})

	it('adds no-gap class when noGap is true', () => {
		const { classes } = useKGridLogic({ noGap: true })
		expect(classes.value).toContain('no-gap')
	})

	it('does not add no-gap class when noGap is false', () => {
		const { classes } = useKGridLogic({ noGap: false })
		expect(classes.value).not.toContain('no-gap')
	})
})
