<template lang="pug">
.taskrecorder-page
	h1 TaskRecorder Example
	p The #[strong TaskRecorder] is a comprehensive application built completely with Katlux UI components. It demonstrates the seamless integration of form elements, layout components, and data visualization.

	KPanel
		template(#header) 🔗 Source Code
		p You can clone the official repository and run it locally to see it in action:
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
}
</style>
