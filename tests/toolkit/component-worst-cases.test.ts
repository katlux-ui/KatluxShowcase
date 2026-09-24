import { describe, it, expect, vi } from 'vitest'
import { useKTextboxLogic } from '../../packages/katlux-toolkit/src/runtime/components/KTextbox/KTextbox.logic'
import { useKDatePickerLogic } from '../../packages/katlux-toolkit/src/runtime/components/KDatePicker/KDatePicker.logic'
import { useKTreeLogic } from '../../packages/katlux-toolkit/src/runtime/components/KTree/KTree.logic'
import { CTreeClientDataProvider } from '../../packages/katlux-providers/services/DataProvider/CTreeClientDataProvider'

describe('UI Toolkit Components — Worst Cases & Extreme Inputs (TASK-010)', () => {
	describe('KTextbox Extreme Inputs: XSS, Surrogates, 100k Characters', () => {
		it('handles massive 100,000 character strings without freezing or throwing', () => {
			const hugeString = 'A'.repeat(100000)
			const { text } = useKTextboxLogic({
				modelValue: hugeString
			}, vi.fn())
			expect(text.value).toBe(hugeString)
			expect(text.value.length).toBe(100000)
		})

		it('handles XSS injection vectors safely as pure data strings', () => {
			const xssVectors = [
				'<script>alert("xss")</script>',
				'"><svg onload=alert(1)>',
				'javascript:/*--></title></style></textarea></script></xmp><svg/onload=\'+/"/+/onmouseover=1/+/[*/[]/+alert(1)//\'>',
				'${alert(1)}'
			]

			for (const vector of xssVectors) {
				const { text } = useKTextboxLogic({
					modelValue: vector
				}, vi.fn())
				expect(text.value).toBe(vector)
			}
		})

		it('handles Unicode surrogate pairs and multi-byte emoji sequences correctly', () => {
			const emojiString = '👨‍👩‍👧‍👦 👩🏽‍💻 🏳️‍🌈 𝕳𝖊𝖑𝖑𝖔 𝒲𝑜𝓇𝓁𝒹'
			const { text } = useKTextboxLogic({
				modelValue: emojiString
			}, vi.fn())
			expect(text.value).toBe(emojiString)
		})
	})

	describe('KTree & KTreeView Cyclic Hierarchical Data Guard', () => {
		it('safely handles circular parent-child references without infinite call stack', () => {
			const treeProvider = new CTreeClientDataProvider()
			// A -> B -> C -> A
			const circularNodes = [
				{ id: 'nodeA', parentId: 'nodeC', name: 'Node A' },
				{ id: 'nodeB', parentId: 'nodeA', name: 'Node B' },
				{ id: 'nodeC', parentId: 'nodeB', name: 'Node C' }
			]

			expect(() => treeProvider.setData(circularNodes)).not.toThrow()
			expect(() => treeProvider.expandAll()).not.toThrow()

			const { visibleRows } = useKTreeLogic({
				dataProvider: treeProvider
			})

			expect(visibleRows.value).toBeDefined()
			expect(visibleRows.value.length).toBeGreaterThan(0)
		})
	})

	describe('KDatePicker & KCalendar Date Worst Cases', () => {
		it('handles negative timestamps (dates before 1970)', () => {
			const props = {
				format: 'YYYY-MM-DD',
				definedDays: [],
				markedDays: []
			}
			const { _date, dateSelected, maskedModel } = useKDatePickerLogic(props)

			// July 20, 1969 (Apollo 11 Moon Landing)
			const historicDate = new Date(1969, 6, 20)
			dateSelected(historicDate)

			expect(maskedModel.value).toBe('1969-07-20')
			expect(_date.value).toBeInstanceOf(Date)
			expect((_date.value as Date).getFullYear()).toBe(1969)
		})

		it('handles far-future dates (Year 9999)', () => {
			const props = {
				format: 'YYYY-MM-DD',
				definedDays: [],
				markedDays: []
			}
			const { _date, dateSelected, maskedModel } = useKDatePickerLogic(props)

			const farFuture = new Date(9999, 11, 31)
			dateSelected(farFuture)

			expect(maskedModel.value).toBe('9999-12-31')
			expect((_date.value as Date).getFullYear()).toBe(9999)
		})

		it('handles invalid date strings gracefully without runtime exceptions', () => {
			const props = {
				format: 'YYYY-MM-DD',
				definedDays: [],
				markedDays: []
			}
			const { maskedModel, _date } = useKDatePickerLogic(props)

			// Set unparseable date
			maskedModel.value = 'invalid-not-a-date'
			expect(() => {
				const current = _date.value
				expect(current).toBeDefined()
			}).not.toThrow()
		})
	})
})
