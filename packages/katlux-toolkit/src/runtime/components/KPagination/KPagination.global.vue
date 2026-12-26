<script lang="ts" setup>
import { useKPaginationLogic, type KPaginationProps, type KPaginationEmits } from './KPagination.logic'
import { usePresetComponent } from '../../composables/usePresetComponent'
import { computed } from 'vue'
import KPaginationDefault from '../../presets/default/components/KPagination/KPagination.vue'

const props = withDefaults(defineProps<KPaginationProps>(), {
	dataProvider: undefined,
	modelValue: undefined,
	currentPage: undefined,
	pageSize: undefined,
	totalItems: undefined,
	rowCountMeta: undefined,
	maxVisiblePages: 10,
	urlPageParam: undefined
})

const emit = defineEmits<KPaginationEmits>()

const {
	dp,
	rowCountMeta,
	isApproximate,
	hasMore,
	isRefillCapped,
	verifiedCount,
	showPagination,
	showTotalLabel,
	totalCountLabel,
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
	goToLast,
	continueLoading
} = useKPaginationLogic(props as KPaginationProps, emit)

const presetComponent = usePresetComponent('KPagination', KPaginationDefault)

const templateProps = computed(() => ({
	dp,
	rowCountMeta: rowCountMeta.value,
	isApproximate: isApproximate.value,
	hasMore: hasMore.value,
	isRefillCapped: isRefillCapped.value,
	verifiedCount: verifiedCount.value,
	showPagination: showPagination.value,
	showTotalLabel: showTotalLabel.value,
	totalCountLabel: totalCountLabel.value,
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
	goToLast,
	continueLoading
}))
</script>

<template lang="pug">
component(:is="presetComponent" v-bind="templateProps")
	template(v-for="(_, slot) in $slots" #[slot]="scope")
		slot(:name="slot" v-bind="scope")
</template>
