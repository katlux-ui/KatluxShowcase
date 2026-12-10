<template lang="pug">
Teleport(to="body" :disabled="!teleport")
	.k-toast-portal-host#katlux-toast-portal
		.k-toast-container(
			v-for="pos in activePositions"
			:key="pos"
			:class="[`pos-${pos}`]"
			role="region"
			aria-label="Notifications"
			@mouseenter="handleMouseEnter"
			@mouseleave="handleMouseLeave"
		)
			TransitionGroup(name="k-toast-stack" tag="div" class="k-toast-stack")
				.k-toast-item(
					v-for="item in getToastsForPosition(pos)"
					:key="item.id"
					@mouseenter="handleMouseEnter"
					@mouseleave="handleMouseLeave"
				)
					KToast(
						:modelValue="true"
						:text="item.text"
						:title="item.title"
						:type="item.type"
						:teleport="false"
						:timeout="0"
						@close="dismiss(item.id)"
					)
</template>

<script lang="ts" setup>
import { computed, onBeforeUnmount } from 'vue'
import { useToast, type KToastPosition } from '#toolkit/composables/useToast'
import KToast from '#toolkit/components/KToast/KToast.global.vue'

const props = withDefaults(defineProps<{
	position?: KToastPosition
	teleport?: boolean
	maxToasts?: number
}>(), {
	teleport: true
})

const { toasts, dismiss, pause, resume } = useToast()

let leaveDebounceTimer: ReturnType<typeof setTimeout> | null = null

const handleMouseEnter = () => {
	if (leaveDebounceTimer) {
		clearTimeout(leaveDebounceTimer)
		leaveDebounceTimer = null
	}
	pause()
}

const handleMouseLeave = () => {
	if (leaveDebounceTimer) {
		clearTimeout(leaveDebounceTimer)
	}
	leaveDebounceTimer = setTimeout(() => {
		resume()
		leaveDebounceTimer = null
	}, 150)
}

onBeforeUnmount(() => {
	if (leaveDebounceTimer) {
		clearTimeout(leaveDebounceTimer)
		leaveDebounceTimer = null
	}
})

const ALL_POSITIONS: KToastPosition[] = [
	'top-right',
	'top-left',
	'top-center',
	'bottom-right',
	'bottom-left',
	'bottom-center'
]

const getToastsForPosition = (pos: KToastPosition) => {
	const list = toasts.value.filter(item => item.position === pos)
	if (props.maxToasts && props.maxToasts > 0) {
		return list.slice(-props.maxToasts)
	}
	return list
}

const activePositions = computed(() => {
	if (props.position) {
		return getToastsForPosition(props.position).length > 0 ? [props.position] : []
	}
	return ALL_POSITIONS.filter(pos => getToastsForPosition(pos).length > 0)
})
</script>

<style lang="scss" scoped>
.k-toast-portal-host {
	pointer-events: none;
}

.k-toast-container {
	position: fixed;
	z-index: 10000;
	display: flex;
	flex-direction: column;
	gap: var(--gap-sm, 10px);
	pointer-events: none;
	padding: var(--gap-lg, 20px);
	box-sizing: border-box;
	max-width: 100vw;

	&.pos-top-right {
		top: 0;
		right: 0;
		align-items: flex-end;
	}

	&.pos-top-left {
		top: 0;
		left: 0;
		align-items: flex-start;
	}

	&.pos-top-center {
		top: 0;
		left: 50%;
		transform: translateX(-50%);
		align-items: center;
	}

	&.pos-bottom-right {
		bottom: 0;
		right: 0;
		align-items: flex-end;
		flex-direction: column-reverse;
	}

	&.pos-bottom-left {
		bottom: 0;
		left: 0;
		align-items: flex-start;
		flex-direction: column-reverse;
	}

	&.pos-bottom-center {
		bottom: 0;
		left: 50%;
		transform: translateX(-50%);
		align-items: center;
		flex-direction: column-reverse;
	}
}

.k-toast-stack {
	display: flex;
	flex-direction: inherit;
	gap: inherit;
	align-items: inherit;
	position: relative;
}

.k-toast-item {
	pointer-events: auto;
}

/* Animations */
.k-toast-stack-enter-active,
.k-toast-stack-leave-active {
	transition: all 0.28s cubic-bezier(0.16, 1, 0.3, 1);
}

.k-toast-stack-enter-from {
	opacity: 0;
	transform: translateY(-16px) scale(0.96);
}

.k-toast-stack-leave-to {
	opacity: 0;
	transform: translateY(-16px) scale(0.96);
}

.k-toast-stack-leave-active {
	position: absolute;
	width: 100%;
	pointer-events: none;
}

.k-toast-stack-move {
	transition: transform 0.28s ease;
}

.pos-bottom-right,
.pos-bottom-left,
.pos-bottom-center {
	.k-toast-stack-enter-from {
		opacity: 0;
		transform: translateY(16px) scale(0.96);
	}
	.k-toast-stack-leave-to {
		opacity: 0;
		transform: translateY(16px) scale(0.96);
	}
}
</style>
