<template lang="pug">

	KGrid(direction="column")
		KPanel
			template(#header) Phone Number
			KMaskTextbox(v-model="_phone" mask="(999) 999-9999" placeholder="Phone number" showClear)
			.values
				span.label Raw value:
				span.value {{ _phone }}

		KPanel
			template(#header) Smart Date (DD/MM/YYYY)
			p.description DD = day (01-31), MM = month (01-12), YYYY = year (4 digits)
			KMaskTextbox(v-model="_date" mask="DD/MM/YYYY" placeholder="DD/MM/YYYY" showClear)
			.values
				span.label Raw value:
				span.value {{ _date }}

		KPanel
			template(#header) US Date (MM-DD-YYYY)
			p.description MM = month (01-12), DD = day (01-31), YYYY = year
			KMaskTextbox(v-model="_usDate" mask="MM-DD-YYYY" placeholder="MM-DD-YYYY" showClear)
			.values
				span.label Raw value:
				span.value {{ _usDate }}

		KPanel
			template(#header) Time (24-hour)
			p.description HH = hour (00-23), mm = minute (00-59), ss = second (00-59)
			KMaskTextbox(v-model="_time" mask="HH:mm:ss" placeholder="HH:mm:ss" showClear)
			.values
				span.label Raw value:
				span.value {{ _time }}

		KPanel
			template(#header) Credit Card
			p.description Mask: 9999 9999 9999 9999
			KMaskTextbox(v-model="_creditCard" mask="9999 9999 9999 9999" placeholder="Credit Card" showClear)
			.values
				span.label Raw value:
				span.value {{ _creditCard }}

		KPanel
			template(#header) Social Security Number
			p.description Mask: 999-99-9999
			KMaskTextbox(v-model="_ssn" mask="999-99-9999" placeholder="SSN" showClear)
			.values
				span.label Raw value:
				span.value {{ _ssn }}

		KPanel
			template(#header) Auto UPPERCASE
			p.description Mask: AAA-AAA (A = auto-uppercase) - Type lowercase letters, they convert!
			KMaskTextbox(v-model="_upper" mask="AAA-AAA" placeholder="AUTO UPPERCASE" showClear)
			.values
				span.label Raw value:
				span.value {{ _upper }}

		KPanel
			template(#header) Auto lowercase
			p.description Mask: aaa-aaa (a = auto-lowercase) - Type uppercase, they convert!
			KMaskTextbox(v-model="_lower" mask="aaa-aaa" placeholder="auto lowercase" showClear)
			.values
				span.label Raw value:
				span.value {{ _lower }}

		KPanel
			template(#header) License Plate (Any Case)
			p.description Mask: LLL-9999 (L = any letter, keeps case as typed)
			KMaskTextbox(v-model="_license" mask="LLL-9999" placeholder="License Plate" showClear)
			.values
				span.label Raw value:
				span.value {{ _license }}

		KPanel
			template(#header) Postal Code
			p.description Mask: L9L 9L9 (Canadian postal code format)
			KMaskTextbox(v-model="_postal" mask="L9L 9L9" placeholder="Postal Code" showClear)
			.values
				span.label Raw value:
				span.value {{ _postal }}

		KPanel
			template(#header) Mixed Format
			p.description Mask: AA99-aaa-*** (A=upper, 9=digit, a=lower, *=alphanumeric)
			KMaskTextbox(v-model="_mixed" mask="AA99-aaa-***" placeholder="Mixed format" showClear)
			.values
				span.label Raw value:
				span.value {{ _mixed }}

</template>

<script lang="ts" setup>
import { ref } from 'vue'

const _phone = ref('')
const _date = ref('')
const _usDate = ref('')
const _time = ref('')
const _creditCard = ref('')
const _ssn = ref('')
const _upper = ref('')
const _lower = ref('')
const _license = ref('')
const _postal = ref('')
const _mixed = ref('')
</script>

