<script lang="ts" setup>
import { usePaginationLogic, PaginationDefaultProps, type PaginationProps } from './Pagination.logic'
import { useTemplateComponent } from '../../composables/useTemplateComponent'
import { computed } from 'vue'
import PaginationDefault from '../../templates/default/Pagination/Pagination.vue'
import { ADataProvider } from '../../services/DataProvider/ADataProvider'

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
} = usePaginationLogic(props as PaginationProps)

const templateComponent = useTemplateComponent('Pagination', PaginationDefault)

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
