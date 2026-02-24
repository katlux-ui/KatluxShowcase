<script lang="ts" setup>
import { useTemplateComponent } from '../../composables/useTemplateComponent'
import KCalendarWeekDefault from '@katlux/toolkit/templates/default/components/KCalendar/KCalendarWeek.vue'

const templateComponent = useTemplateComponent('KCalendarWeek', KCalendarWeekDefault)
</script>

<template lang="pug">
component(:is="templateComponent")
</template>
