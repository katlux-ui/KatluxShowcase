import type { ScaffoldDensity } from '../../../types.js'

/** Rendered Pug/HTML templates and `<script setup>` code for a scaffolded component. */
export interface ComponentSnippetDef {
	templatePug: string
	templateHtml: string
	script: string
}

/** Factory signature for producing a component snippet given a variant and density. */
export type SnippetBuilder = (variant?: string, density?: ScaffoldDensity) => ComponentSnippetDef

