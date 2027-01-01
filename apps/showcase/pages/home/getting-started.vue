<template lang="pug">
.getting-started-page
	h1 Getting Started
	p.api-description This guide walks you through the "TaskRecorder" application, a practical example of how to build with Katlux.

	KGrid(direction="column" gap="xl")
		section
			h2.section-title The TaskRecorder Application
			p The #[strong TaskRecorder] is a basic application that allows users to pick a date, add tasks with titles and descriptions, and visualize them on a calendar. It demonstrates the seamless integration of form elements, layout components, and data visualization.

		KPanel.form-preview
			template(#header) Interactive Form Preview
			p.api-description Try typing into the reactive #[code KTextbox] below and click #[strong Reset] to clear the bound state.
			KGrid(direction="column" gap="md")
				KGrid(align="center" gap="sm")
					KTextbox(v-model="sampleInput" placeholder="Enter your name..." showClear)
					KButton(type="light" size="small" @click="sampleInput = ''") Reset
				p.reactive-output
					strong Live Output: 
					span {{ sampleInput || '(empty)' }}
			
		section
			h2.section-title Core Components Used
			p The application is built using the following Katlux components:
			ul.component-list
				li #[code KGrid]: For flexible layout and alignment of the form and calendar.
				li #[code KPanel]: To create titled containers for different sections of the UI.
				li #[code KDatePicker]: For selecting and displaying the active date in a masked format.
				li #[code KCalendar]: To visualize tasks on a monthly view with marked dates.
				li #[code KTextbox], #[code KTextarea], and #[code KButton]: For intuitive task entry.

		KPanel
			template(#header) 1. The Template Structure
			p The application uses a split layout. The left side contains the task entry form, and the right side displays the calendar and the list of tasks for the selected day. #[em (If you use Nuxt, you can wrap this in #[code NuxtLayout].)]
			CodeBlock(lang="vue")
				pre(v-pre).
					&lt;template lang="pug"&gt;
					NuxtLayout
						KGrid(align="stretch" flexChild=true)
							//- Left side: Task Entry Form
							KPanel(title="Add New Task")
								KGrid(direction="column" align="stretch")
									KDatePicker(
										v-model:maskedModel="pickerValue",
										:dateSelected="updateSelectedDay",
										:calendarDay="selectedDay",
										:definedDays="definedDays",
										format="YYYY-MM-DD"
									)
									KTextbox(v-model="newTaskLabel", placeholder="Task Title (e.g. Finish the project)")
									KTextarea(v-model="newTaskDescription", placeholder="Description (Some additional details...)")
									KButton(type="primary", size="medium" @click="addTask") Add Task

							//- Right side: Calendar & Events
							KGrid(align="stretch" flexChild=true)
								KPanel(title="Monthly View")
									KCalendar(
										view="month",
										:viewCount="1",
										:day="selectedDay",
										:monthSelectedDay="selectedDay",
										:dayClicked="dayClicked",
										:definedDays="definedDays",
										:markedDays="markedDays"
									)
								//- Bottom section: List of Events for the selected day
								KPanel(title="Tasks for Today")
									div(v-if="filteredTasks.length === 0")
										p No tasks for the selected date.
									KGrid(v-else direction="column")
										KGrid(v-for="task in filteredTasks" :key="task.label")
											KGrid(direction="column")
												h3 {{ task.label }}
												p {{ task.description }}
					&lt;/template&gt;

		KPanel
			template(#header) 2. The Application Logic
			p The logic handles date formatting, task filtering based on the selected day (including recurring events like birthdays), and adding new tasks to the reactive #[code markedDays] array.
			CodeBlock(lang="typescript")
				pre(v-pre).
					&lt;script setup lang="ts"&gt;
					import { ref, computed, watch } from 'vue'

					// 1. Define custom styled recurring days (e.g. Weekends)
					const definedDays = [
						{
							date: {
								startDate: '2025-01-01',
								endDate: '2025-12-31',
								recurringRules: [{ unit: 'month', daysOfWeek: ['Sat', 'Sun'], unitOccuranceStartIndex: 0 }]
							},
							dayStyle: { isOffday: true, isUnderlined: true, isDisabled: true }
						}
					]

					// 2. Highlight specific events or dates
					const markedDays = ref([
						{
							date: { recurringRules: [{ unit: 'year', daysOfYear: [{ month: 1, day: 30 }] }] },
							type: 'error',
							label: 'My Birthday',
							description: 'This is my birthday'
						}
					])

					const selectedDay = ref(new Date(2026, 2, 28))
					selectedDay.value.setHours(0, 0, 0, 0)
					const newTaskLabel = ref('')
					const newTaskDescription = ref('')

					const formatDate = (date) => {
						if (!date) return ''
						const year = date.getFullYear()
						const month = String(date.getMonth() + 1).padStart(2, '0')
						const day = String(date.getDate()).padStart(2, '0')
						return `${year}-${month}-${day}`
					}

					const pickerValue = computed({
						get: () => formatDate(selectedDay.value),
						set: (val) => updateSelectedDay(val)
					})

					const filteredTasks = computed(() => {
						const currentStr = formatDate(selectedDay.value)
						return markedDays.value.filter(d => {
							if (d.date.startDate === currentStr) return true
							if (d.date.recurringRules && d.date.recurringRules[0].unit === 'year') {
								const rule = d.date.recurringRules[0]
								if (rule.daysOfYear && rule.daysOfYear.length > 0) {
									const birthday = rule.daysOfYear[0]
									const birthdayStr = `-${String(birthday.month).padStart(2, '0')}-${String(birthday.day).padStart(2, '0')}`
									return currentStr.endsWith(birthdayStr)
								}
							}
							return false
						})
					})

					const addTask = () => {
						if (!newTaskLabel.value || newTaskLabel.value.trim() === '') return
						setTimeout(() => {
							const dateStr = formatDate(selectedDay.value)
							markedDays.value = [
								...markedDays.value,
								{
									date: { startDate: dateStr, endDate: dateStr },
									type: 'success',
									label: newTaskLabel.value,
									description: newTaskDescription.value
								}
							]
							newTaskLabel.value = ''
							newTaskDescription.value = ''
						}, 100)
					}

					const updateSelectedDay = (val) => {
						if (!val) return
						let newDate = null
						if (val instanceof Date) {
							newDate = new Date(val)
						} else if (typeof val === 'string') {
							const parts = val.split('-')
							if (parts.length === 3) {
								newDate = new Date(parseInt(parts[0]), parseInt(parts[1]) - 1, parseInt(parts[2]))
							}
						}
						if (newDate && selectedDay.value.getTime() !== newDate.getTime()) {
							selectedDay.value = newDate
						}
					}

					const dayClicked = (date, marked) => {
						updateSelectedDay(date)
					}
					&lt;/script&gt;

		section
			h2.section-title Summary & Developer Guide
			p The TaskRecorder demonstrates how quickly you can build a functional, beautiful application by combining Katlux components. It runs identically in both Vue 3 (Vite) and Nuxt 3 — see #[NuxtLink.dev-link(to="/home/install") Installation &amp; Compatibility] to get started with either setup.
			p
				NuxtLink.dev-link(to="/developers") 📖 View Developer Guide
</template>

<script lang="ts" setup>
import { ref } from 'vue'

const sampleInput = ref('')
</script>

<style lang="scss" scoped>
.getting-started-page {
	padding-bottom: var(--gap-lg);

	p {
		margin-bottom: 1rem;
		line-height: 1.6;
	}

	.dev-link {
		color: var(--link-color, var(--primary-500, #2563eb));
		font-weight: 500;
		text-decoration: none;

		&:hover {
			text-decoration: underline;
			color: var(--link-hover-color, var(--primary-700, #1d4ed8));
		}
	}

	.component-list {
		margin: 1rem 0 1.5rem 1.5rem;
		
		li {
			margin-bottom: 0.5rem;
			color: var(--font-color-secondary);
		}
	}

	h2 {
		margin: 2rem 0 1rem;
		font-size: 1.5rem;
		color: var(--font-color-heading);
	}

	.reactive-output {
		margin: 0;
		color: var(--font-color-primary);
	}

	:not(pre) > code {
		background-color: var(--neutral-200);
		color: var(--font-color-primary);
		padding: 0.2rem 0.4rem;
		border-radius: 4px;
		font-family: monospace;
		font-size: 0.9em;
	}
}
</style>