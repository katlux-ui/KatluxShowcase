<script lang="ts" setup>
import { useKPaginationLogic, KPaginationDefaultProps, type KPaginationProps, type KPaginationEmits } from './KPagination.logic'
import { usePresetComponent } from '../../composables/usePresetComponent'
import { computed } from 'vue'
import KPaginationDefault from '../../presets/default/components/KPagination/KPagination.vue'
import type { ADataProvider } from '@katlux/providers'

interface Props {
	dataProvider?: ADataProvider
	modelValue?: number
	currentPage?: number
	pageSize?: number
	totalItems?: number
	maxVisiblePages?: number
	urlPageParam?: string
}
const props = withDefaults(defineProps<Props>(), {
	dataProvider: undefined,
	modelValue: undefined,
	currentPage: undefined,
	pageSize: undefined,
	totalItems: undefined,
	maxVisiblePages: 10,
	urlPageParam: undefined
})

const emit = defineEmits<{
	(e: 'update:modelValue', value: number): void
	(e: 'update:currentPage', value: number): void
	(e: 'update:pageSize', value: number): void
	(e: 'change', value: number): void
	(e: 'page-click', value: number): void
}>()

const {
	dp,
	totalPages,
	currentPage,
	getPageHref,
	visiblePages,
	showPrevButton,
	showNextButton,
	showFirstEllipsis,
	showLastEllipsis,
	pageClicked,
	goToPrev,
	goToNext,
	goToFirst,
	goToLast
} = useKPaginationLogic(props as KPaginationProps, emit)

const presetComponent = usePresetComponent('KPagination', KPaginationDefault)

const templateProps = computed(() => ({
	dp,
	currentPage: currentPage.value,
	totalPages: totalPages.value,
	getPageHref,
	visiblePages: visiblePages.value,
	showPrevButton: showPrevButton.value,
	showNextButton: showNextButton.value,
	showFirstEllipsis: showFirstEllipsis.value,
	showLastEllipsis: showLastEllipsis.value,
	pageClicked,
	goToPrev,
	goToNext,
	goToFirst,
	goToLast
}))
</script>

<template lang="pug">
component(:is="presetComponent" v-bind="templateProps")
</template>
