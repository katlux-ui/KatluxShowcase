<script lang="ts" setup>
import { usePresetComponent } from '../../composables/usePresetComponent'
import KSearchTreeDropdownDefault from '@katlux/toolkit/presets/default/components/KSearchTreeDropdown/KSearchTreeDropdown.vue'

const presetComponent = usePresetComponent('KSearchTreeDropdown', KSearchTreeDropdownDefault)
</script>

<template lang="pug">
component(:is="presetComponent")
</template>
