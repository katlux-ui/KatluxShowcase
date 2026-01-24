<script lang="ts" setup>
import { useTemplateComponent } from '../../../composables/useTemplateComponent'
import UICalendarWeekDefault from '@nui/toolkit/templates/default/components/UICalendar/UICalendarWeek.vue'

const templateComponent = useTemplateComponent('UICalendarWeek', UICalendarWeekDefault)
</script>

<template lang="pug">
component(:is="templateComponent")
</template>
