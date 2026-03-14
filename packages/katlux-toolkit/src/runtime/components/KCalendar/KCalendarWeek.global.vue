<script lang="ts" setup>
import { usePresetComponent } from '../../composables/usePresetComponent'
import KCalendarWeekDefault from '../../presets/default/components/KCalendar/KCalendarWeek.vue'

const presetComponent = usePresetComponent('KCalendarWeek', KCalendarWeekDefault)
</script>

<template lang="pug">
component(:is="presetComponent")
</template>
