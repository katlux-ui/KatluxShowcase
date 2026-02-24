<script lang="ts" setup>
import { useTemplateComponent } from '../../composables/useTemplateComponent'
import KSearchTreeDropdownDefault from '@katlux/toolkit/templates/default/components/KSearchTreeDropdown/KSearchTreeDropdown.vue'

const templateComponent = useTemplateComponent('KSearchTreeDropdown', KSearchTreeDropdownDefault)
</script>

<template lang="pug">
component(:is="templateComponent")
</template>
