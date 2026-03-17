export interface IChartExportContext {
	exportPng: (canvas: HTMLCanvasElement, filename?: string) => void
	exportSvg: (svgEl: SVGSVGElement, filename?: string) => void
}

export function useChartExport(): IChartExportContext {
	const download = (href: string, filename: string) => {
		const a = document.createElement('a')
		a.href = href
		a.download = filename
		a.style.display = 'none'
		document.body.appendChild(a)
		a.click()
		document.body.removeChild(a)
	}

	const exportPng = (canvas: HTMLCanvasElement, filename = 'chart.png') => {
		try {
			const dataUrl = canvas.toDataURL('image/png')
			download(dataUrl, filename)
		} catch (e) {
			console.error('[KChart] PNG export failed:', e)
		}
	}

	const exportSvg = (svgEl: SVGSVGElement, filename = 'chart.svg') => {
		try {
			const serializer = new XMLSerializer()
			const svgStr = serializer.serializeToString(svgEl)
			const blob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' })
			const url = URL.createObjectURL(blob)
			download(url, filename)
			URL.revokeObjectURL(url)
		} catch (e) {
			console.error('[KChart] SVG export failed:', e)
		}
	}

	return { exportPng, exportSvg }
}
