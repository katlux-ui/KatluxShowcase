<template lang="pug">
.k-product-list-item
	.item-image(v-if="item.image && !imageFailed")
		img(:src="item.image" :alt="item.title" @error="handleImageError")
	.item-image-placeholder(v-else)
		KIcon(iconname="tabler:photo" class="placeholder-icon")
	.item-details
		h3.item-title {{ item.title }}
		p.item-description(v-if="item.description") {{ item.description }}
		.item-price(v-if="formattedPrice") {{ formattedPrice }}
	.item-actions(v-if="hasActions")
		KButton(
			v-for="(action, index) in rowActions" 
			:key="index" 
			:class="action.color || 'primary'" 
			@click="action.action(item)"
		) 
			template(v-if="action.icon" #icon)
				KIcon(:iconname="action.icon")
			| {{ action.label }}
</template>

<script lang="ts" setup>
import { ref } from 'vue'
import type { KProductItemData, KProductRowAction } from '../../types/product'

const props = defineProps<{
	item: KProductItemData
	rowActions?: KProductRowAction[]
	locale?: string
}>()

const imageFailed = ref(false)
const handleImageError = () => {
	imageFailed.value = true
}

import { useKProductListItemLogic } from './KProductListItem.logic'
const { hasActions, formattedPrice } = useKProductListItemLogic(props)
</script>

<style lang="scss" scoped>
.k-product-list-item {
	display: flex;
	flex-direction: column;
	border: 1px solid var(--border-color-light, #e9ecef);
	border-radius: var(--border-radius-md, 8px);
	overflow: hidden;
	background: var(--bg-color-surface, #ffffff);
	transition: box-shadow 0.2s ease, transform 0.2s ease;
	height: 100%;
	
	&:hover {
		box-shadow: var(--shadow-md, 0 4px 12px rgba(0,0,0,0.08));
		transform: translateY(-2px);
	}

	.item-image, .item-image-placeholder {
		width: 100%;
		aspect-ratio: 1;
		overflow: hidden;
		display: flex;
		align-items: center;
		justify-content: center;
		background: var(--bg-color-muted, #f8f9fa);
		border-bottom: 1px solid var(--border-color-light, #e9ecef);
	}

	.item-image img {
		width: 100%;
		height: 100%;
		object-fit: cover;
		transition: transform 0.3s ease;
	}

	&:hover .item-image img {
		transform: scale(1.05);
	}

	.item-image-placeholder {
		.placeholder-icon {
			font-size: 3rem;
			color: var(--text-color-muted, #adb5bd);
			opacity: 0.5;
		}
	}

	.item-details {
		padding: var(--gap-md, 16px);
		flex-grow: 1;
		display: flex;
		flex-direction: column;
	}

	.item-title {
		margin: 0 0 var(--gap-xs, 4px) 0;
		font-size: var(--font-size-lg, 1.1rem);
		font-weight: 600;
		color: var(--text-color-primary, #212529);
		line-height: 1.3;
	}

	.item-description {
		margin: 0 0 var(--gap-sm, 8px) 0;
		font-size: var(--font-size-sm, 0.9rem);
		color: var(--text-color-secondary, #6c757d);
		line-height: 1.4;
		flex-grow: 1;
		display: -webkit-box;
		-webkit-line-clamp: 2;
		-webkit-box-orient: vertical;
		overflow: hidden;
	}

	.item-price {
		font-size: var(--font-size-xl, 1.25rem);
		font-weight: 700;
		color: var(--color-primary, #0d6efd);
		margin-top: auto;
		padding-top: var(--gap-sm, 8px);
	}

	.item-actions {
		padding: var(--gap-md, 16px);
		padding-top: 0;
		display: flex;
		gap: var(--gap-sm, 8px);
		flex-wrap: wrap;
		
		:deep(.KButton) {
			flex: 1;
			min-width: 100px;
		}
	}
}
</style>
