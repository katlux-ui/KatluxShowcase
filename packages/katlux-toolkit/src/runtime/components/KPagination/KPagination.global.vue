<script lang="ts" setup>
import { useKPaginationLogic, KPaginationDefaultProps, type KPaginationProps } from './KPagination.logic'
import { usePresetComponent } from '../../composables/usePresetComponent'
import { computed } from 'vue'
import KPaginationDefault from '../../presets/default/components/KPagination/KPagination.vue'
import { ADataProvider } from '@katlux/providers'

interface Props {
	dataProvider: ADataProvider
}
const props = withDefaults(defineProps<Props>(), {})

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
} = useKPaginationLogic(props as KPaginationProps)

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
