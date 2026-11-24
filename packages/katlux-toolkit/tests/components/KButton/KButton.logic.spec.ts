import { describe, it, expect, vi } from 'vitest'
import { ref } from 'vue'
import { useKButtonLogic, type KButtonProps } from '#toolkit/components/KButton/KButton.logic'

function makeEmit() {
	return vi.fn() as any
}

describe('KButton Logic', () => {
	it('defaults to non-link and enabled', () => {
		const props: KButtonProps = { disabled: false, loading: false }
		const { isLink, isDisabled } = useKButtonLogic(props, makeEmit())
		expect(isLink.value).toBe(false)
		expect(isDisabled.value).toBe(false)
	})

	it('isLink is true when href is provided', () => {
		const props: KButtonProps = { href: 'https://example.com' }
		const { isLink } = useKButtonLogic(props, makeEmit())
		expect(isLink.value).toBe(true)
	})

	it('isDisabled is true when disabled prop is set', () => {
		const props: KButtonProps = { disabled: true }
		const { isDisabled } = useKButtonLogic(props, makeEmit())
		expect(isDisabled.value).toBe(true)
	})

	it('isDisabled is true when loading prop is set', () => {
		const props: KButtonProps = { loading: true }
		const { isDisabled } = useKButtonLogic(props, makeEmit())
		expect(isDisabled.value).toBe(true)
	})

	it('buttonClasses includes type and size', () => {
		const props: KButtonProps = { type: 'primary', size: 'large' }
		const { buttonClasses } = useKButtonLogic(props, makeEmit())
		expect(buttonClasses.value).toContain('primary')
		expect(buttonClasses.value).toContain('large')
	})

	it('buttonClasses defaults to default and medium', () => {
		const { buttonClasses } = useKButtonLogic({}, makeEmit())
		expect(buttonClasses.value).toContain('default')
		expect(buttonClasses.value).toContain('medium')
	})

	it('buttonClasses includes icon-only when iconOnly is true', () => {
		const props: KButtonProps = { iconOnly: true }
		const { buttonClasses } = useKButtonLogic(props, makeEmit())
		const classes = buttonClasses.value as any[]
		const iconOnlyClass = classes.find(c => typeof c === 'object' && 'icon-only' in c)
		expect(iconOnlyClass?.['icon-only']).toBe(true)
	})

	it('onClick emits click event when not disabled', () => {
		const emit = makeEmit()
		const { onClick } = useKButtonLogic({}, emit)
		onClick()
		expect(emit).toHaveBeenCalledWith('click')
	})

	it('onClick does NOT emit when disabled', () => {
		const emit = makeEmit()
		const { onClick } = useKButtonLogic({ disabled: true }, emit)
		onClick()
		expect(emit).not.toHaveBeenCalled()
	})

	it('onClick does NOT emit when loading', () => {
		const emit = makeEmit()
		const { onClick } = useKButtonLogic({ loading: true }, emit)
		onClick()
		expect(emit).not.toHaveBeenCalled()
	})
})
