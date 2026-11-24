import { describe, it, expect, beforeEach, vi } from 'vitest'
import { reactive, nextTick } from 'vue'
import {
	useKIconLogic,
	formatIconSize,
	registerSvgIcon,
	getCachedSvgIcon,
	clearSvgCache,
	type KIconProps
} from '#toolkit/components/KIcon/KIcon.logic'

describe('KIcon Logic', () => {
	beforeEach(() => {
		clearSvgCache()
		vi.restoreAllMocks()
	})

	it('formatIconSize converts a plain number to px string', () => {
		expect(formatIconSize(12)).toBe('12px')
		expect(formatIconSize(0)).toBe('0px')
		expect(formatIconSize('24')).toBe('24px')
		expect(formatIconSize('2rem')).toBe('2rem')
		expect(formatIconSize('var(--size)')).toBe('var(--size)')
		expect(formatIconSize(undefined)).toBeUndefined()
		expect(formatIconSize('')).toBeUndefined()
	})

	it('width of undefined resolves to undefined', () => {
		expect(formatIconSize(undefined)).toBeUndefined()
	})

	it('height defaults to 12px when not specified', () => {
		const props = reactive<KIconProps>({
			iconname: 'test'
		})
		const { heightPx } = useKIconLogic(props)
		expect(heightPx.value).toBe('12px')
	})

	it('supports inline raw SVG strings directly', () => {
		const inlineSvg = '<svg viewBox="0 0 10 10"><circle cx="5" cy="5" r="5"/></svg>'
		const props = reactive<KIconProps>({
			iconname: inlineSvg
		})
		const { iconComponent } = useKIconLogic(props)
		expect(iconComponent.value).toBe(inlineSvg)
	})

	it('supports synchronous custom SVG icon registration', () => {
		const customSvg = '<svg id="custom"></svg>'
		registerSvgIcon('my-custom-icon', customSvg)

		expect(getCachedSvgIcon('my-custom-icon')).toBe(customSvg)

		const props = reactive<KIconProps>({
			iconname: 'my-custom-icon'
		})
		const { iconComponent } = useKIconLogic(props)
		expect(iconComponent.value).toBe(customSvg)
	})

	it('supports async on-demand SVG icon registration and lazy loading', async () => {
		const asyncSvg = '<svg id="async-loaded"></svg>'
		const loader = vi.fn().mockResolvedValue(asyncSvg)

		registerSvgIcon('my-lazy-icon', loader)

		const props = reactive<KIconProps>({
			iconname: 'my-lazy-icon'
		})
		const { iconComponent } = useKIconLogic(props)

		// Loader was triggered
		expect(loader).toHaveBeenCalledTimes(1)

		// Wait for microtask resolution
		await Promise.resolve()
		await nextTick()

		expect(iconComponent.value).toBe(asyncSvg)
		// Icon is now cached
		expect(getCachedSvgIcon('my-lazy-icon')).toBe(asyncSvg)
	})

	it('reacts dynamically to iconname changes', async () => {
		registerSvgIcon('icon-a', '<svg id="a"></svg>')
		registerSvgIcon('icon-b', '<svg id="b"></svg>')

		const props = reactive<KIconProps>({
			iconname: 'icon-a'
		})
		const { iconComponent } = useKIconLogic(props)
		expect(iconComponent.value).toBe('<svg id="a"></svg>')

		props.iconname = 'icon-b'
		await nextTick()
		expect(iconComponent.value).toBe('<svg id="b"></svg>')
	})
})
