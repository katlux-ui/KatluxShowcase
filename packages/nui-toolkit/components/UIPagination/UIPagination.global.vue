<script lang="ts" setup>
import { useUIPaginationLogic, UIPaginationDefaultProps, type UIPaginationProps } from './UIPagination.logic'
import { useTemplateComponent } from '../../composables/useTemplateComponent'
import { computed } from 'vue'
import UIPaginationDefault from '@nui/toolkit/templates/default/components/UIPagination/UIPagination.vue'
import { ADataProvider } from '@nui/providers/services/DataProvider/ADataProvider.ts'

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
} = useUIPaginationLogic(props as UIPaginationProps)

const templateComponent = useTemplateComponent('UIPagination', UIPaginationDefault)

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
