<script lang="ts" setup>
import { useUIPaginationLogic, KPaginationDefaultProps, type KPaginationProps } from './KPagination.logic'
import { useTemplateComponent } from '../../composables/useTemplateComponent'
import { computed } from 'vue'
import KPaginationDefault from '@katlux/toolkit/templates/default/components/KPagination/KPagination.vue'
import { ADataProvider } from '@katlux/providers/services/DataProvider/ADataProvider.ts'

interface Props {
	dataProvider: ADataProvider
}
const props = withDefaults(defineProps<Props>(), {})

const {
	dp,
	totalPages,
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
} = useUIPaginationLogic(props as KPaginationProps)

const templateComponent = useTemplateComponent('KPagination', KPaginationDefault)

const templateProps = computed(() => ({
	dp,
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
component(:is="templateComponent" v-bind="templateProps")
</template>
