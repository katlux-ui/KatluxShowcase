export interface IChartExportContext {
	exportPng: (canvas: HTMLCanvasElement, filename?: string) => void
	exportSvg: (svgEl: SVGSVGElement, filename?: string, canvas?: HTMLCanvasElement | null) => void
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

	const exportSvg = (svgEl: SVGSVGElement, filename = 'chart.svg', canvas?: HTMLCanvasElement | null) => {
		try {
			const clone = svgEl.cloneNode(true) as SVGSVGElement
			if (!clone.getAttribute('xmlns')) {
				clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg')
			}

			// If canvas exists, embed its rendered graphic into the SVG so the export is not an empty file
			if (canvas) {
				const dataUrl = canvas.toDataURL('image/png')
				const imageEl = document.createElementNS('http://www.w3.org/2000/svg', 'image')
				imageEl.setAttribute('href', dataUrl)
				imageEl.setAttribute('x', '0')
				imageEl.setAttribute('y', '0')
				const w = canvas.style.width ? parseFloat(canvas.style.width) : (canvas.width || svgEl.clientWidth || 400)
				const h = canvas.style.height ? parseFloat(canvas.style.height) : (canvas.height || svgEl.clientHeight || 400)
				imageEl.setAttribute('width', String(w))
				imageEl.setAttribute('height', String(h))
				clone.insertBefore(imageEl, clone.firstChild)
			}

			const serializer = new XMLSerializer()
			const svgStr = serializer.serializeToString(clone)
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
