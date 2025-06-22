<template lang="pug">
	UIPanel
		UIMaskTextbox(v-model="_text" mask="(999) 999-9999" placeholder="Phone number" showClear)
		p Masked value: {{ _text }}
		UIMaskTextbox(v-model="_date" mask="99/99/9999" placeholder="Date (MM/DD/YYYY)" showClear)
		p Masked value: {{ _date }}
		UIMaskTextbox(v-model="_creditCard" mask="9999 9999 9999 9999" placeholder="Credit Card" showClear)
		p Masked value: {{ _creditCard }}
		UIMaskTextbox(v-model="_mixed" mask="9999(AAA)9999" placeholder="Mixed" showClear)
		p Masked value: {{ _mixed }}

</template>

<script lang="ts" setup>
	import { ref } from 'vue'
	const _text = ref('')
	const _date = ref('')
	const _creditCard = ref('')
	const _mixed = ref('')
</script>

<style lang="sass"></style>
