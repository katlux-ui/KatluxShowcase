<script lang="ts" setup>
import { useTemplateComponent } from '../../../composables/useTemplateComponent'
import UIAlertDefault from '@nui/toolkit/templates/default/components/UIAlert/UIAlert.vue'

const templateComponent = useTemplateComponent('UIAlert', UIAlertDefault)
</script>

<template lang="pug">
component(:is="templateComponent")
</template>
