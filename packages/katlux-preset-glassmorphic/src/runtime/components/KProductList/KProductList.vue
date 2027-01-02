<template lang="pug">
.glass-product-list(
	:class="{ 'is-grid': isGrid, 'is-list': !isGrid, 'is-virtual-scroll': props.virtualScroll }"
	:style="containerVars"
)
	.glass-product-list__header(v-if="!loading && !error && !isEmpty")
		.glass-product-list__count
			span.glass-product-list__dot(aria-hidden="true")
			span {{ rowCount }} {{ t('items') }}
		.glass-product-list__layout-badge {{ isGrid ? t('Grid') : t('List') }}

	//- Loading state
	.glass-product-list__loading(v-if="loading && (!props.virtualScroll || displayRows.length === 0)")
		slot(name="loading" :loading="loading")
			.glass-product-list__container
				.glass-product-skeleton(v-for="i in skeletonCount" :key="i")
					.glass-product-skeleton__media
					.glass-product-skeleton__body
						.glass-product-skeleton__line.is-title
						.glass-product-skeleton__line.is-desc
						.glass-product-skeleton__line.is-price

	//- Error state
	.glass-product-list__error(v-else-if="error && isEmpty" role="alert")
		slot(name="error" :error="error" :retry="retry")
			.glass-product-error-card
				KIcon(iconname="warning" :width="18" :height="18")
				span.glass-product-error-card__message {{ formatVirtualErrorMessage(error, t('Failed to load data')) }}
				KButton(size="small" type="light" @click="retry") {{ t('Retry') }}

	//- Empty state
	.glass-product-list__empty(v-else-if="isEmpty")
		slot(name="empty")
			.glass-product-empty-card
				KIcon(iconname="tabler:package-off" :width="32" :height="32")
				p.glass-product-empty-card__message {{ props.emptyText || t('No products found') }}

	//- Virtual scrolling mode
	.glass-product-list__viewport(
		v-else-if="props.virtualScroll"
		ref="containerRef"
		tabindex="0"
		role="feed"
		aria-busy="false"
		:style="containerCssVars"
		@scroll.passive="onScroll"
		@keydown.down.prevent="onKeyDownDown"
		@keydown.up.prevent="onKeyDownUp"
	)
		.glass-product-list__spacer.is-top(aria-hidden="true")
		.glass-product-list__container
			template(v-for="(item, index) in displayRows" :key="itemKey(item, startIndex + index)")
				.glass-product-list__error-item(
					v-if="item?.__error"
					:role="isFirstErrorInRun(index) ? 'alert' : undefined"
				)
					slot(name="error" :error="item.error ?? error" :item="item" :retry="retry")
						.glass-product-error-card
							KIcon(iconname="warning" :width="16" :height="16")
							span.glass-product-error-card__message {{ formatVirtualErrorMessage(item.error ?? error, t('Failed to load data')) }}
							KButton(size="small" type="light" @click="retry") {{ t('Retry') }}
				slot(v-else-if="$slots.default" :item="item" :index="startIndex + index")
				article.glass-product-card(v-else)
					.glass-product-card__media
						img(
							v-if="item.image && !failedImages[itemKey(item, startIndex + index)]"
							:src="String(item.image)"
							:alt="String(item.title || '')"
							@error="markImageFailed(itemKey(item, startIndex + index))"
						)
						.glass-product-card__placeholder(v-else)
							KIcon(iconname="tabler:photo" :width="36" :height="36")
						.glass-product-card__price-pill(v-if="formatPrice(item)") {{ formatPrice(item) }}
					.glass-product-card__body
						h3.glass-product-card__title {{ item.title }}
						p.glass-product-card__description(v-if="item.description") {{ item.description }}
						.glass-product-card__actions(v-if="hasActions")
							KButton(
								v-for="(action, aIdx) in props.rowActions"
								:key="aIdx"
								:type="action.color || 'primary'"
								size="small"
								@click="action.action(item)"
							)
								template(v-if="action.icon" #icon)
									KIcon(:iconname="action.icon")
								| {{ action.label }}
		.glass-product-list__spacer.is-bottom(aria-hidden="true")

	//- Standard paginated mode
	.glass-product-list__container(v-else)
		template(v-for="(item, index) in pageRows" :key="itemKey(item, index)")
			slot(v-if="$slots.default" :item="item" :index="index")
			article.glass-product-card(v-else)
				.glass-product-card__media
					img(
						v-if="item.image && !failedImages[itemKey(item, index)]"
						:src="String(item.image)"
						:alt="String(item.title || '')"
						@error="markImageFailed(itemKey(item, index))"
					)
					.glass-product-card__placeholder(v-else)
						KIcon(iconname="tabler:photo" :width="36" :height="36")
					.glass-product-card__price-pill(v-if="formatPrice(item)") {{ formatPrice(item) }}
				.glass-product-card__body
					h3.glass-product-card__title {{ item.title }}
					p.glass-product-card__description(v-if="item.description") {{ item.description }}
					.glass-product-card__actions(v-if="hasActions")
						KButton(
							v-for="(action, aIdx) in props.rowActions"
							:key="aIdx"
							:type="action.color || 'primary'"
							size="small"
							@click="action.action(item)"
						)
							template(v-if="action.icon" #icon)
								KIcon(:iconname="action.icon")
							| {{ action.label }}

	.glass-product-list__footer(v-if="!props.virtualScroll && !isEmpty")
		KPagination(
			:data-provider="props.dataProvider"
			:url-page-param="props.urlPageParam"
			@update:current-page="emitPageUpdate"
			@update:page-size="emit('update:pageSize', $event)"
		)
</template>

<script lang="ts" setup>
import { computed, reactive, watch, type PropType } from 'vue'
import type { ADataProvider } from '@katlux/providers'
import { useKatluxI18n } from '#toolkit/composables/useKatluxI18n'
import { useVirtualDataset, formatVirtualErrorMessage } from '#toolkit/composables/useVirtualDataset'
import type { IGlassmorphicProductAction, IGlassmorphicProductItem } from '../../../../types'

const CURRENCY_MAP: Record<string, string> = {
	TL: 'TRY',
	tl: 'TRY',
	'₺': 'TRY',
	TRY: 'TRY',
	USD: 'USD',
	usd: 'USD',
	'$': 'USD',
	EUR: 'EUR',
	eur: 'EUR',
	'€': 'EUR',
	GBP: 'GBP',
	gbp: 'GBP',
	'£': 'GBP',
	JPY: 'JPY',
	jpy: 'JPY',
	'¥': 'JPY'
}

const DEFAULT_CURRENCY_LOCALES: Record<string, string> = {
	TRY: 'tr-TR',
	EUR: 'de-DE',
	GBP: 'en-GB',
	JPY: 'ja-JP',
	USD: 'en-US'
}

const props = defineProps({
	dataProvider: {
		type: Object as PropType<ADataProvider>,
		required: true
	},
	layout: {
		type: String as PropType<'grid' | 'list'>,
		default: 'grid'
	},
	rowActions: {
		type: Array as PropType<IGlassmorphicProductAction[]>,
		default: () => []
	},
	gridColumns: {
		type: [Number, String],
		default: 4
	},
	gap: {
		type: String,
		default: '1rem'
	},
	locale: {
		type: String,
		default: undefined
	},
	emptyText: {
		type: String,
		default: undefined
	},
	currentPage: {
		type: Number,
		default: undefined
	},
	pageSize: {
		type: Number,
		default: undefined
	},
	virtualScroll: {
		type: Boolean,
		default: false
	},
	itemHeight: {
		type: Number,
		default: undefined
	},
	viewportHeight: {
		type: Number,
		default: 600
	},
	buffer: {
		type: Number,
		default: 2
	},
	urlPageParam: {
		type: String,
		default: undefined
	}
})

const emit = defineEmits<{
	(e: 'update:currentPage' | 'update:pageSize', value: number): void
}>()

const { t } = useKatluxI18n()

const failedImages = reactive<Record<string, boolean>>({})
const itemKey = (item: IGlassmorphicProductItem, fallback: number): string => String(item?.id ?? fallback)
const markImageFailed = (key: string) => {
	failedImages[key] = true
}

const isGrid = computed(() => props.layout !== 'list')
const columnsCount = computed(() => (isGrid.value ? Number(props.gridColumns) || 4 : 1))
const hasActions = computed(() => props.rowActions.length > 0)
const skeletonCount = computed(() => Number(props.gridColumns) || 4)

const effectiveItemHeight = computed(() => {
	if (typeof props.itemHeight === 'number' && props.itemHeight > 0) return props.itemHeight
	return isGrid.value ? 360 : 152
})

const {
	pageRows,
	displayRows,
	datasetItems,
	startIndex,
	containerRef,
	onScroll,
	containerCssVars,
	loading,
	error,
	retry,
	rowCount,
	currentPage: dpCurrentPage,
	pageSize: dpPageSize,
	setCurrentPage,
	setPageSize
} = useVirtualDataset<IGlassmorphicProductItem>({
	dataProvider: () => props.dataProvider,
	virtualScroll: () => Boolean(props.virtualScroll),
	itemHeight: effectiveItemHeight,
	viewportHeight: () => props.viewportHeight || 600,
	columns: columnsCount,
	buffer: () => props.buffer ?? 2,
	pageSize: () => props.pageSize
})

watch([() => props.currentPage, () => props.pageSize], ([page, size]) => {
	if (size !== undefined && size !== dpPageSize.value) {
		const targetPage = page !== undefined ? page : dpCurrentPage.value
		if (typeof props.dataProvider?.setPageSize === 'function') {
			props.dataProvider.setPageSize(size, false)
			if (targetPage !== dpCurrentPage.value) {
				setCurrentPage(targetPage)
			}
		} else {
			setPageSize(size)
		}
	} else if (page !== undefined && page !== dpCurrentPage.value) {
		setCurrentPage(page)
	}
}, { immediate: true })

let lastEmittedPage: number | undefined
const emitPageUpdate = (val: number) => {
	if (lastEmittedPage === val) return
	lastEmittedPage = val
	queueMicrotask(() => {
		if (lastEmittedPage === val) lastEmittedPage = undefined
	})
	emit('update:currentPage', val)
}

watch(dpCurrentPage, emitPageUpdate)
watch(dpPageSize, (val) => {
	emit('update:pageSize', val)
})

const containerVars = computed(() => ({
	'--glass-product-grid-cols': String(props.gridColumns),
	'--glass-product-gap': props.gap
}))

const isEmpty = computed(() => {
	if (props.virtualScroll) {
		return datasetItems.value.length === 0
	}
	return pageRows.value.length === 0
})

const isFirstErrorInRun = (index: number): boolean => {
	if (index <= 0) return true
	const prev = displayRows.value[index - 1]
	return !prev?.__error
}

const onKeyDownDown = () => {
	if (containerRef.value) {
		containerRef.value.scrollTop += effectiveItemHeight.value
	}
}

const onKeyDownUp = () => {
	if (containerRef.value) {
		containerRef.value.scrollTop = Math.max(0, containerRef.value.scrollTop - effectiveItemHeight.value)
	}
}

const formatPrice = (item: IGlassmorphicProductItem): string => {
	const price = item.price
	if (price === undefined || price === null || typeof price !== 'number' || !Number.isFinite(price)) {
		return ''
	}
	const cleanCurr = (item.currency || 'USD').trim()
	const isoCode = CURRENCY_MAP[cleanCurr] || cleanCurr.toUpperCase()
	const activeLocale = props.locale || DEFAULT_CURRENCY_LOCALES[isoCode] || 'en-US'
	try {
		return new Intl.NumberFormat(activeLocale, {
			style: 'currency',
			currency: isoCode
		}).format(price)
	} catch {
		return `${item.currency || ''} ${price.toFixed(2)}`.trim()
	}
}
</script>

<style lang="scss" scoped>
.glass-product-list {
	width: 100%;
	display: flex;
	flex-direction: column;
	gap: var(--gap-md, 16px);

	&__header {
		display: flex;
		align-items: center;
		justify-content: space-between;
		padding: var(--gap-sm, 8px) var(--gap-md, 16px);
		border-radius: var(--border-radius-full, 9999px);
		background: var(--background-color-light, rgba(255, 255, 255, 0.65));
		backdrop-filter: var(--panel-backdrop-filter, blur(16px) saturate(180%));
		-webkit-backdrop-filter: var(--panel-backdrop-filter, blur(16px) saturate(180%));
		border: 1px solid var(--border-color-light, rgba(255, 255, 255, 0.45));
		box-shadow: var(--shadow-sm);
		font-size: var(--font-size-xs, 12px);
		font-weight: var(--font-weight-medium, 500);
		color: var(--font-color-secondary, #334155);
	}

	&__count {
		display: inline-flex;
		align-items: center;
		gap: var(--gap-sm, 8px);
	}

	&__dot {
		width: 8px;
		height: 8px;
		border-radius: var(--border-radius-full, 9999px);
		background: var(--primary-500, #6366f1);
		box-shadow: 0 0 10px var(--primary-300, rgba(99, 102, 241, 0.35));
	}

	&__layout-badge {
		padding: 2px 10px;
		border-radius: var(--border-radius-full, 9999px);
		background: var(--primary-100, rgba(99, 102, 241, 0.14));
		color: var(--primary-700, #4f46e5);
		border: 1px solid var(--primary-300, rgba(99, 102, 241, 0.35));
		text-transform: uppercase;
		letter-spacing: 0.04em;
		font-size: 11px;
	}

	&__container {
		width: 100%;
	}

	&.is-grid &__container {
		display: grid;
		grid-template-columns: repeat(var(--glass-product-grid-cols, 4), minmax(0, 1fr));
		gap: var(--glass-product-gap, 1rem);
	}

	&.is-list &__container {
		display: flex;
		flex-direction: column;
		gap: var(--glass-product-gap, 1rem);
	}

	&__viewport {
		overflow-y: auto;
		max-height: var(--virtual-container-height, 600px);
		position: relative;
		width: 100%;

		&:focus-visible {
			outline: 2px solid var(--primary-500, #6366f1);
			outline-offset: -2px;
		}
	}

	&__spacer {
		width: 100%;
		flex-shrink: 0;

		&.is-top {
			height: var(--virtual-spacer-top, 0px);
		}

		&.is-bottom {
			height: var(--virtual-spacer-bottom, 0px);
		}
	}

	&__error-item {
		grid-column: 1 / -1;
	}

	&__footer {
		display: flex;
		justify-content: flex-end;
		padding: var(--gap-sm, 8px) var(--gap-md, 16px);
		border-radius: var(--border-radius-lg, 20px);
		background: var(--background-color-medium, rgba(255, 255, 255, 0.45));
		backdrop-filter: var(--panel-backdrop-filter, blur(16px) saturate(180%));
		-webkit-backdrop-filter: var(--panel-backdrop-filter, blur(16px) saturate(180%));
		border: 1px solid var(--border-color-light, rgba(255, 255, 255, 0.45));
		box-shadow: var(--shadow-sm);
	}
}

.glass-product-card {
	position: relative;
	display: flex;
	flex-direction: column;
	height: 100%;
	overflow: hidden;
	border-radius: var(--border-radius-lg, 20px);
	background: var(--background-color-light, rgba(255, 255, 255, 0.65));
	backdrop-filter: var(--panel-backdrop-filter, blur(16px) saturate(180%));
	-webkit-backdrop-filter: var(--panel-backdrop-filter, blur(16px) saturate(180%));
	border: 1px solid var(--border-color-light, rgba(255, 255, 255, 0.45));
	box-shadow: var(--shadow-sm);
	transition: transform var(--transition-fast, 0.15s ease), box-shadow var(--transition-fast, 0.15s ease), border-color var(--transition-fast, 0.15s ease);

	&:hover {
		transform: translateY(-4px);
		box-shadow: var(--shadow-md);
		border-color: var(--primary-300, rgba(99, 102, 241, 0.35));

		.glass-product-card__media img {
			transform: scale(1.06);
		}
	}

	.is-list & {
		flex-direction: row;
		align-items: stretch;

		.glass-product-card__media {
			width: 168px;
			min-width: 168px;
			aspect-ratio: 4 / 3;
			border-bottom: none;
			border-right: 1px solid var(--border-color-light, rgba(255, 255, 255, 0.45));
		}
	}

	&__media {
		position: relative;
		width: 100%;
		aspect-ratio: 1;
		overflow: hidden;
		display: flex;
		align-items: center;
		justify-content: center;
		background: linear-gradient(135deg, var(--primary-100, rgba(99, 102, 241, 0.14)), var(--accent-100, rgba(6, 182, 212, 0.14)));
		border-bottom: 1px solid var(--border-color-light, rgba(255, 255, 255, 0.45));

		img {
			width: 100%;
			height: 100%;
			object-fit: cover;
			transition: transform var(--transition-normal, 0.3s ease);
		}
	}

	&__placeholder {
		color: var(--primary-500, #6366f1);
		opacity: 0.65;
	}

	&__price-pill {
		position: absolute;
		top: var(--gap-sm, 8px);
		right: var(--gap-sm, 8px);
		padding: 4px 12px;
		border-radius: var(--border-radius-full, 9999px);
		background: var(--primary-500, #6366f1);
		color: var(--font-color-light, #ffffff);
		font-size: var(--font-size-xs, 12px);
		font-weight: var(--font-weight-bold, 700);
		box-shadow: var(--shadow-sm);
		backdrop-filter: blur(8px);
		-webkit-backdrop-filter: blur(8px);
	}

	&__body {
		flex: 1;
		display: flex;
		flex-direction: column;
		gap: var(--gap-sm, 8px);
		padding: var(--gap-md, 16px);
	}

	&__title {
		margin: 0;
		font-size: var(--font-size-md, 16px);
		font-weight: var(--font-weight-semibold, 600);
		color: var(--font-color-heading, #020617);
		line-height: 1.3;
	}

	&__description {
		margin: 0;
		font-size: var(--font-size-sm, 14px);
		color: var(--font-color-secondary, #334155);
		line-height: 1.45;
		flex: 1;
		display: -webkit-box;
		-webkit-line-clamp: 2;
		-webkit-box-orient: vertical;
		overflow: hidden;
	}

	&__actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--gap-sm, 8px);
		margin-top: auto;
		padding-top: var(--gap-sm, 8px);
	}
}

.glass-product-empty-card,
.glass-product-error-card {
	display: flex;
	align-items: center;
	justify-content: center;
	gap: var(--gap-sm, 8px);
	padding: var(--gap-lg, 24px);
	border-radius: var(--border-radius-lg, 20px);
	backdrop-filter: var(--panel-backdrop-filter, blur(16px) saturate(180%));
	-webkit-backdrop-filter: var(--panel-backdrop-filter, blur(16px) saturate(180%));
	border: 1px solid var(--border-color-light, rgba(255, 255, 255, 0.45));
	box-shadow: var(--shadow-sm);
}

.glass-product-empty-card {
	flex-direction: column;
	background: var(--background-color-light, rgba(255, 255, 255, 0.65));
	color: var(--font-color-secondary, #334155);

	&__message {
		margin: 0;
		font-size: var(--font-size-sm, 14px);
	}
}

.glass-product-error-card {
	flex-wrap: wrap;
	background: var(--error-color-light, rgba(244, 63, 94, 0.18));
	border-color: var(--error-color, #f43f5e);
	color: var(--error-color, #f43f5e);

	&__message {
		font-size: var(--font-size-sm, 14px);
	}
}

.glass-product-skeleton {
	overflow: hidden;
	border-radius: var(--border-radius-lg, 20px);
	background: var(--background-color-light, rgba(255, 255, 255, 0.65));
	backdrop-filter: var(--panel-backdrop-filter, blur(16px) saturate(180%));
	-webkit-backdrop-filter: var(--panel-backdrop-filter, blur(16px) saturate(180%));
	border: 1px solid var(--border-color-light, rgba(255, 255, 255, 0.45));
	box-shadow: var(--shadow-sm);

	&__media {
		width: 100%;
		aspect-ratio: 1;
		background: linear-gradient(90deg, var(--background-color-medium) 25%, var(--border-color-light) 50%, var(--background-color-medium) 75%);
		background-size: 200% 100%;
		animation: glass-shimmer 1.5s infinite;
	}

	&__body {
		display: flex;
		flex-direction: column;
		gap: var(--gap-sm, 8px);
		padding: var(--gap-md, 16px);
	}

	&__line {
		height: 14px;
		border-radius: var(--border-radius-full, 9999px);
		background: linear-gradient(90deg, var(--background-color-medium) 25%, var(--border-color-light) 50%, var(--background-color-medium) 75%);
		background-size: 200% 100%;
		animation: glass-shimmer 1.5s infinite;

		&.is-title { width: 68%; }
		&.is-desc { width: 92%; height: 12px; }
		&.is-price { width: 38%; height: 18px; }
	}
}

@keyframes glass-shimmer {
	0% { background-position: 200% 0; }
	100% { background-position: -200% 0; }
}
</style>
