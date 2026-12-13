<template lang="pug">
h1 Icon
p.api-description Use the KIcon component to display unified SVG icons from the toolkit assets.

KTabs
	KTabItem(title="Examples" :isOpen="true")
		ShowcaseViewer(title="Unified SVG Icons")
			template(#showcase)
				KGrid.icon-grid(align="center")
					KGrid(direction="column" align="center")
						KIcon(iconname="close" width="30" height="30").colorRed
						span.icon-name close
					KGrid(direction="column" align="center")
						KIcon(iconname="search" width="30" height="30").hover
						span.icon-name search
					KGrid(direction="column" align="center")
						KIcon(iconname="chevron" width="30" height="30")
						span.icon-name chevron
					KGrid(direction="column" align="center")
						KIcon(iconname="calendar" width="32" height="32").calendar-blue-pink
						span.icon-name calendar
					KGrid(direction="column" align="center")
						KIcon(iconname="home" width="30" height="30")
						span.icon-name home
					KGrid(direction="column" align="center")
						KIcon(iconname="arrow-left" width="30" height="30")
						span.icon-name arrow-left
					KGrid(direction="column" align="center")
						KIcon(iconname="arrow-right" width="30" height="30")
						span.icon-name arrow-right
					KGrid(direction="column" align="center")
						KIcon(iconname="arrow-up" width="30" height="30")
						span.icon-name arrow-up
					KGrid(direction="column" align="center")
						KIcon(iconname="arrow-down" width="30" height="30")
						span.icon-name arrow-down
					KGrid(direction="column" align="center")
						KIcon(iconname="plus" width="30" height="30")
						span.icon-name plus
					KGrid(direction="column" align="center")
						KIcon(iconname="minus" width="30" height="30")
						span.icon-name minus
					KGrid(direction="column" align="center")
						KIcon(iconname="multiply" width="30" height="30")
						span.icon-name multiply
					KGrid(direction="column" align="center")
						KIcon(iconname="divide" width="30" height="30")
						span.icon-name divide
					KGrid(direction="column" align="center")
						KIcon(iconname="info" width="30" height="30")
						span.icon-name info
					KGrid(direction="column" align="center")
						KIcon(iconname="mail" width="30" height="30")
						span.icon-name mail
					KGrid(direction="column" align="center")
						KIcon(iconname="type" width="30" height="30")
						span.icon-name type
					KGrid(direction="column" align="center")
						KIcon(iconname="hash" width="30" height="30")
						span.icon-name hash
					KGrid(direction="column" align="center")
						KIcon(iconname="user" width="30" height="30")
						span.icon-name user
					KGrid(direction="column" align="center")
						KIcon(iconname="check" width="30" height="30")
						span.icon-name check
					KGrid(direction="column" align="center")
						KIcon(iconname="settings" width="30" height="30")
						span.icon-name settings
					KGrid(direction="column" align="center")
						KIcon(iconname="trash" width="30" height="30")
						span.icon-name trash
					KGrid(direction="column" align="center")
						KIcon(iconname="edit" width="30" height="30")
						span.icon-name edit
					KGrid(direction="column" align="center")
						KIcon(iconname="menu" width="30" height="30")
						span.icon-name menu
					KGrid(direction="column" align="center")
						KIcon(iconname="more-vertical" width="30" height="30")
						span.icon-name more-vertical
					KGrid(direction="column" align="center")
						KIcon(iconname="warning" width="30" height="30")
						span.icon-name warning
					KGrid(direction="column" align="center")
						KIcon(iconname="eye" width="30" height="30")
						span.icon-name eye
					KGrid(direction="column" align="center")
						KIcon(iconname="eye-off" width="30" height="30")
						span.icon-name eye-off
					KGrid(direction="column" align="center")
						KIcon(iconname="logout" width="30" height="30")
						span.icon-name logout
					KGrid(direction="column" align="center")
						KIcon(iconname="refresh" width="30" height="30")
						span.icon-name refresh
					KGrid(direction="column" align="center")
						KIcon(iconname="download" width="30" height="30")
						span.icon-name download
					KGrid(direction="column" align="center")
						KIcon(iconname="upload" width="30" height="30")
						span.icon-name upload
					KGrid(direction="column" align="center")
						KIcon(iconname="link" width="30" height="30")
						span.icon-name link
					KGrid(direction="column" align="center")
						KIcon(iconname="file" width="30" height="30")
						span.icon-name file
					KGrid(direction="column" align="center")
						KIcon(iconname="folder" width="30" height="30")
						span.icon-name folder
					KGrid(direction="column" align="center")
						KIcon(iconname="bell" width="30" height="30")
						span.icon-name bell
					KGrid(direction="column" align="center")
						KIcon(iconname="phone" width="30" height="30")
						span.icon-name phone
					KGrid(direction="column" align="center")
						KIcon(iconname="message-square" width="30" height="30")
						span.icon-name message-square
					KGrid(direction="column" align="center")
						KIcon(iconname="star" width="30" height="30")
						span.icon-name star
					KGrid(direction="column" align="center")
						KIcon(iconname="heart" width="30" height="30")
						span.icon-name heart
					KGrid(direction="column" align="center")
						KIcon(iconname="shopping-bag" width="30" height="30")
						span.icon-name shopping-bag
					KGrid(direction="column" align="center")
						KIcon(iconname="share" width="30" height="30")
						span.icon-name share
					KGrid(direction="column" align="center")
						KIcon(iconname="lock" width="30" height="30")
						span.icon-name lock
					KGrid(direction="column" align="center")
						KIcon(iconname="map-pin" width="30" height="30")
						span.icon-name map-pin
					KGrid(direction="column" align="center")
						KIcon(iconname="copy" width="30" height="30")
						span.icon-name copy
					KGrid(direction="column" align="center")
						KIcon(iconname="external-link" width="30" height="30")
						span.icon-name external-link
					KGrid(direction="column" align="center")
						KIcon(iconname="clock" width="30" height="30")
						span.icon-name clock
					KGrid(direction="column" align="center")
						KIcon(iconname="camera" width="30" height="30")
						span.icon-name camera
					KGrid(direction="column" align="center")
						KIcon(iconname="image" width="30" height="30")
						span.icon-name image
			template(#code)
				CodeBlock
					pre.
						// Regular Icon
						KIcon(iconname="close" width="30" height="30")

						// Icon with hover effect
						KIcon(iconname="search" width="30" height="30").hover

						// Icon with rotation
						KIcon(iconname="chevron" width="30" height="30" rotate="45")

						// Two-tone icon using custom CSS variables
						KIcon(iconname="calendar" width="32" height="32").calendar-blue-pink

						&lt;style&gt;
						.hover {
							cursor: pointer;
							color: var(--primary-300);
						}
						.hover:hover {
							color: var(--primary-700);
						}
						
						.calendar-blue-pink {
							color: var(--primary-700); /* Main color */
							--icon-secondary: var(--primary-900); /* Secondary layer color */
						}
						&lt;/style&gt;
	KTabItem(title="API Reference")
		KGrid(direction="column")
					KPanel
						template(#header) Attributes
						p.api-description Configure the KIcon component using these attributes.
						table.api-table
							thead
								tr
									th Name
									th Type
									th Default
									th Description
							tbody
								tr
									td iconname
									td string
									td ''
									td Built-in icon name (without .svg), raw inline &lt;svg&gt; string, or custom name registered via registerSvgIcon
								tr
									td name
									td string
									td undefined
									td Optional alias for iconname
								tr
									td width
									td number | string
									td undefined
									td The width of the icon (in pixels or css value)
								tr
									td height
									td number | string
									td 12
									td The height of the icon (in pixels or css value)
								tr
									td rotate
									td number | string
									td 0
									td The rotation angle in degrees
					KPanel
						template(#header) Styling
						p.api-description Icons inherit their primary color from <code>currentColor</code>, so you can change their main color by setting the CSS <code>color</code> property on the component.
						p.api-description For more complex two-tone icons (like the <code>calendar</code> icon), you can override the secondary color by defining the <code>--icon-secondary</code> CSS variable.
					KPanel
						template(#header) Security &amp; Sanitization
						p.api-description All inline and registered SVG strings rendered by <code>KIcon</code> are sanitized through <code>sanitizeHtml</code> (<code>@katlux/toolkit</code>, <code>runtime/utils/sanitize.ts</code>), an SSR-safe, zero-DOM strict allowlist tokenizer and reconstructor.
						p.api-description Because it runs without <code>DOMParser</code> or <code>jsdom</code>, it produces identical output in Browser, Node SSR, and Edge workers while stripping event handlers, <code>&lt;script&gt;</code>, <code>&lt;style&gt;</code>, <code>&lt;foreignObject&gt;</code>, external or <code>javascript:</code> <code>&lt;use href&gt;</code> references, and entity-encoded URI payloads.
</template>

<script lang="ts" setup>
	import _KIcon from '@katlux/toolkit/components/KIcon/KIcon.global.vue'
	// Register KIcon for use in the preset
</script>

<style lang="scss">
	.icon-grid {
		gap: 2rem;
		flex-wrap: wrap;
	}

	.hover {
		cursor: pointer;
		color: var(--primary-300);
		&:hover {
			color: var(--primary-700);
		}
	}
	.calendar-blue-pink {
		color: var(--primary-400);

		--icon-secondary: var(--red-500);
	}
	.icon-name {
		font-size: 0.75rem;
		color: var(--color-text-500);
	}
</style>
