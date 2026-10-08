<template lang="pug">
.taskrecorder-page
	h1 TaskRecorder Example
	p The #[strong TaskRecorder] is a comprehensive application built completely with Katlux UI components. It demonstrates the seamless integration of form elements, layout components, and data visualization.

	KPanel.mb-1rem
		template(#header) 🌐 Live Demo
		p We have a live demo available online. You can explore the application directly in your browser:
		p
			KButton(type="primary" href="https://taskrecorder.katlux.dev/" target="_blank") Open Live Demo (https://taskrecorder.katlux.dev/)

	KPanel.mb-1rem
		template(#header) 🚀 Performance & Presetting Showcase
		p This application generates #[strong 1,000,000 (1 million)] rows of data on the client side and renders it flawlessly in real-time, demonstrating Katlux's high-performance virtualization. It also features a fully custom #[code cyber-brand] preset that completely transforms the look and feel of the standard components!

	KPanel
		template(#header) 🔗 Source Code
		p You can clone the official repository and run it locally to see it in action #[span.opensource-note (We will open source it soon)]:
		CodeBlock(lang="bash")
			pre.
				git clone git@github.com:katlux-ui/TaskRecorder.git
				cd TaskRecorder
				npm install
				npm run dev
</template>

<style lang="scss" scoped>
.taskrecorder-page {
	padding-bottom: var(--gap-lg);
	h1 { margin-bottom: 1rem; }
	p { margin-bottom: 1rem; line-height: 1.6; }
	.mb-1rem { margin-bottom: 1.5rem; }
	.opensource-note {
		font-size: 0.85rem;
		color: var(--font-color-secondary, #64748b);
		font-style: italic;
	}
}
</style>
