<script lang="ts" setup>
import { useTemplateComponent } from '../../../composables/useTemplateComponent'
import UIRangeSliderDefault from '@nui/toolkit/templates/default/components/UIRangeSlider/UIRangeSlider.vue'

const templateComponent = useTemplateComponent('UIRangeSlider', UIRangeSliderDefault)
</script>

<template lang="pug">
component(:is="templateComponent")
</template>
