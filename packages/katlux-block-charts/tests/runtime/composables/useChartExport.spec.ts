import { describe, it, expect, vi } from 'vitest'
import { useChartExport } from '#block-charts/composables/useChartExport'

describe('useChartExport', () => {
	it('exportSvg embeds canvas image data into the SVG so the output is not an empty clipPath', () => {
		const { exportSvg } = useChartExport()

		// Mock SVG with empty clipPath (the bug state)
		const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
		const defs = document.createElementNS('http://www.w3.org/2000/svg', 'defs')
		svg.appendChild(defs)

		// Mock canvas
		const canvas = document.createElement('canvas')
		canvas.width = 500
		canvas.height = 300
		const ctx = canvas.getContext('2d')
		if (ctx) {
			ctx.fillStyle = 'blue'
			ctx.fillRect(0, 0, 500, 300)
		}

		// Spy on URL.createObjectURL and Blob
		let generatedSvgString = ''
		const originalBlob = global.Blob
		global.Blob = vi.fn(function (parts: any[], options: any) {
			generatedSvgString = parts.join('')
			return new originalBlob(parts, options)
		}) as any

		const originalCreateObjectURL = URL.createObjectURL
		URL.createObjectURL = vi.fn(() => 'blob:mock-url')
		URL.revokeObjectURL = vi.fn()

		exportSvg(svg, 'test-chart.svg', canvas)

		expect(generatedSvgString).toContain('<image')
		expect(generatedSvgString).toContain('data:image/png')
		expect(generatedSvgString).toContain('width="500"')
		expect(generatedSvgString).toContain('height="300"')

		// Restore
		global.Blob = originalBlob
		URL.createObjectURL = originalCreateObjectURL
	})
})
