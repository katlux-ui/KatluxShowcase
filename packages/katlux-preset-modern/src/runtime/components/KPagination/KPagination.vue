<template lang="pug">
.k-pagination-modern(v-if="totalPages > 1")
    ul.pagination-list
        li
            KButton.nav-btn(
                :onClick="goToPrev"
                :isDisabled="!showPrevButton"
                :buttonClasses="['light', 'small']"
                :aria-label="t('Previous page')"
            ) ‹

        li(v-if="showFirstEllipsis")
            KButton.page-btn(
                :onClick="goToFirst"
                :buttonClasses="['light', 'small']"
                :isLink="!!getPageHref(1)"
                :href="getPageHref(1)"
            ) 1
        
        li(v-if="showFirstEllipsis")
            span.ellipsis ...

        li(v-for="item in visiblePages" :key="item")
            KButton.page-btn(
                :onClick="() => pageClicked(item)"
                :buttonClasses="[item === dp.currentPage.value ? 'primary' : 'light', 'small']"
                :isLink="!!getPageHref(item)"
                :href="getPageHref(item)"
            ) {{ item }}

        li(v-if="showLastEllipsis")
            span.ellipsis ...

        li(v-if="showLastEllipsis")
            KButton.page-btn(
                :onClick="goToLast"
                :buttonClasses="['light', 'small']"
                :isLink="!!getPageHref(totalPages)"
                :href="getPageHref(totalPages)"
            ) {{ totalPages }}

        li
            KButton.nav-btn(
                :onClick="goToNext"
                :isDisabled="!showNextButton"
                :buttonClasses="['light', 'small']"
                :aria-label="t('Next page')"
            ) ›
</template>

<script setup lang="ts">
// Modern Pagination Template
const nuxtApp = useNuxtApp?.()
const t = (key: string) => nuxtApp?.$t ? nuxtApp.$t(key) : key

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
.k-pagination-modern {
    display: flex;
    justify-content: flex-end;
    font-family: var(--font-family);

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
        color: var(--neutral-400);
        font-size: var(--font-size-sm);
    }
}
</style>
