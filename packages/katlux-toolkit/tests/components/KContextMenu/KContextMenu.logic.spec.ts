import { describe, it, expect, vi } from 'vitest'
import { useKContextMenuLogic } from '#toolkit/components/KContextMenu/KContextMenu.logic'

describe('useKContextMenuLogic Unit Tests', () => {
	it('emits update:isOpen false on clickoutside', () => {
		const emit = vi.fn()
		const { clickoutside, open } = useKContextMenuLogic({ isOpen: true }, emit)

		clickoutside()
		expect(open.value).toBe(false)
		expect(emit).toHaveBeenCalledWith('update:isOpen', false)
	})

	it('positions context menu based on mouse x and y props', () => {
		const emit = vi.fn()
		const { updatePosition, menuRect } = useKContextMenuLogic({ isOpen: true, x: 250, y: 400 }, emit)

		updatePosition()

		expect(menuRect.value.left).toBe(250)
		expect(menuRect.value.top).toBe(400)
	})

	it('resolves body teleport target by default when outside modal', () => {
		const emit = vi.fn()
		const { teleportTarget, isInModal } = useKContextMenuLogic({ isOpen: true }, emit)
		expect(isInModal.value).toBe(false)
		expect(teleportTarget.value).toBe('body')
	})
})
