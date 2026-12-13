import { computed, type PropType } from 'vue'
import type { KProductItemData, KProductRowAction, KProductListItemProps } from '@katlux/block-ecommerce/types'

export type { KProductItemData, KProductRowAction, KProductListItemProps } from '@katlux/block-ecommerce/types'

export const KProductListItemDefaultProps = {
	item: {
		type: Object as PropType<KProductItemData>,
		required: true as const,
	},
	rowActions: {
		type: Array as PropType<KProductRowAction[]>,
		default: () => [],
	},
	locale: {
		type: String as PropType<string>,
		default: undefined,
	}
}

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

export function formatCurrencyPrice(price: number | undefined | null, rawCurrency?: string, locale?: string): string {
	if (price === undefined || price === null || typeof price !== 'number' || !Number.isFinite(price)) {
		return ''
	}

	const cleanCurr = (rawCurrency || 'USD').trim()
	const isoCode = CURRENCY_MAP[cleanCurr] || cleanCurr.toUpperCase()

	// Use explicit locale, or deterministic currency default to prevent SSR hydration mismatches
	const activeLocale = locale || DEFAULT_CURRENCY_LOCALES[isoCode] || 'en-US'

	try {
		return new Intl.NumberFormat(activeLocale, {
			style: 'currency',
			currency: isoCode
		}).format(price)
	} catch {
		// Fallback for non-ISO currencies or unsupported environments: never throw
		try {
			const formattedNumber = new Intl.NumberFormat(activeLocale, {
				minimumFractionDigits: 2,
				maximumFractionDigits: 2
			}).format(price)
			return `${rawCurrency || ''} ${formattedNumber}`.trim()
		} catch {
			return `${rawCurrency || ''} ${price.toFixed(2)}`.trim()
		}
	}
}

export function useKProductListItemLogic(props: KProductListItemProps) {
	const hasActions = computed(() => props.rowActions && props.rowActions.length > 0)

	const formattedPrice = computed(() => {
		return formatCurrencyPrice(props.item.price, props.item.currency, props.locale)
	})

	return {
		hasActions,
		formattedPrice
	}
}
