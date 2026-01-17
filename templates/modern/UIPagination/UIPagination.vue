<template lang="pug">
.ui-pagination-modern(v-if="totalPages > 1")
    ul.pagination-list
        li
            UIButton.nav-btn(
                :onClick="goToPrev"
                :isDisabled="!showPrevButton"
                :buttonClasses="['light', 'small']"
                aria-label="Previous page"
            ) ‹

        li(v-if="showFirstEllipsis")
            UIButton.page-btn(
                :onClick="goToFirst"
                :buttonClasses="['light', 'small']"
                :isLink="!!getPageHref(1)"
                :href="getPageHref(1)"
            ) 1
        
        li(v-if="showFirstEllipsis")
            span.ellipsis ...

        li(v-for="item in visiblePages" :key="item")
            UIButton.page-btn(
                :onClick="() => pageClicked(item)"
                :buttonClasses="[item === dp.currentPage.value ? 'primary' : 'light', 'small']"
                :isLink="!!getPageHref(item)"
                :href="getPageHref(item)"
            ) {{ item }}

        li(v-if="showLastEllipsis")
            span.ellipsis ...

        li(v-if="showLastEllipsis")
            UIButton.page-btn(
                :onClick="goToLast"
                :buttonClasses="['light', 'small']"
                :isLink="!!getPageHref(totalPages)"
                :href="getPageHref(totalPages)"
            ) {{ totalPages }}

        li
            UIButton.nav-btn(
                :onClick="goToNext"
                :isDisabled="!showNextButton"
                :buttonClasses="['light', 'small']"
                aria-label="Next page"
            ) ›
</template>

<script setup lang="ts">
// Modern Pagination Template
// Using standard props instead of defineModel since there isn't a single v-model value here really
// But actually Pagination usually updates currentPage via the dataProvider action, so no v-model needed.

defineProps<{
    dp: any
    totalPages: number
    getPageHref: (page: number) => string | undefined
    visiblePages: number[]
    showPrevButton: boolean
    showNextButton: boolean
    showFirstEllipsis: boolean
    showLastEllipsis: boolean
    pageClicked: (item: number) => void
    goToPrev: () => void
    goToNext: () => void
    goToFirst: () => void
    goToLast: () => void
}>()
</script>

<style lang="scss" scoped>
.ui-pagination-modern {
    display: flex;
    justify-content: flex-end;
    font-family: inherit;

    .pagination-list {
        display: flex;
        gap: 4px;
        list-style: none;
        padding: 0;
        margin: 0;
        align-items: center;

        li {
            display: flex;
            align-items: center;
        }
    }



    .ellipsis {
        padding: 0 4px;
        color: #94a3b8;
        font-size: 0.875rem;
    }
}
</style>
