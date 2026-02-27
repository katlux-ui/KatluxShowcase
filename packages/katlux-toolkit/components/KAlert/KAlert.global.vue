<script lang="ts" setup>
import { usePresetComponent } from '../../composables/usePresetComponent'
import KAlertDefault from '@katlux/toolkit/presets/default/components/KAlert/KAlert.vue'

const presetComponent = usePresetComponent('KAlert', KAlertDefault)
</script>

<template lang="pug">
component(:is="presetComponent")
</template>
