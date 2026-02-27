<script lang="ts" setup>
import { usePresetComponent } from '../../composables/usePresetComponent'
import KSearchTreeDefault from '@katlux/toolkit/presets/default/components/KSearchTree/KSearchTree.vue'

const presetComponent = usePresetComponent('KSearchTree', KSearchTreeDefault)
</script>

<template lang="pug">
component(:is="presetComponent")
</template>
