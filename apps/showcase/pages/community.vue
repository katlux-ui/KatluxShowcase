<template lang="pug">
.community-page
	h1 Community
	p Welcome to the Katlux Community!
	KPanel
		template(#header) 💬 GitHub Discussions
		p This is where we have the community. Join us to ask questions, share ideas, and connect with other developers using Katlux.
		.link-row
			a.dev-link(href="https://github.com/katlux-ui/KatluxShowcase/discussions" target="_blank" rel="noopener") Visit GitHub Discussions
			span.opensource-note  (We will open source it soon)
</template>

<script lang="ts" setup>
// Community page setup
</script>

<style lang="scss" scoped>
.community-page {
	padding-bottom: var(--gap-lg, 2rem);
	
	h1 { 
		margin-bottom: 1rem; 
		color: var(--font-color-heading); 
	}
	
	p { 
		margin-bottom: 1.5rem; 
		line-height: 1.6; 
	}

	.link-row {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: 0.5rem;
		margin-top: 0.5rem;
	}
	
	.dev-link {
		display: inline-block;
		color: var(--link-color, var(--primary-500, #2563eb));
		font-weight: 500;
		text-decoration: none;
		
		&:hover {
			text-decoration: underline;
			color: var(--link-hover-color, var(--primary-700, #1d4ed8));
		}
	}

	.opensource-note {
		font-size: 0.85rem;
		color: var(--font-color-secondary, #64748b);
		font-style: italic;
	}
}
</style>
