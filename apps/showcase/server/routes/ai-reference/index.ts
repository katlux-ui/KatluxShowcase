export default defineEventHandler(async (event) => {
	// Dynamically generates the Katlux skill index.
	// This is downloaded by katlux-add-ref and saved as .agents/skills/KATLUX_INDEX.md.
	// It is always overwritten on each install/update run, so the skill list
	// stays current without any manual developer maintenance.

	const SKILLS: Array<{ name: string; file: string; description: string; whenToUse: string }> = [
		{
			name: 'katlux-config',
			file: 'katlux-config/SKILL.md',
			description: 'Project setup, `nuxt.config.ts`, `app.config.ts`, packages, dev workflow',
			whenToUse: 'Setting up the project, installing packages, monorepo commands',
		},
		{
			name: 'katlux-components',
			file: 'katlux-components/SKILL.md',
			description: 'All UI component APIs (props, slots, events, examples)',
			whenToUse: 'Working with any Katlux Vue component',
		},
		{
			name: 'katlux-providers',
			file: 'katlux-providers/SKILL.md',
			description: 'Data management, `ADataProvider`, all provider classes, composables, caching, encryption, API protocol',
			whenToUse: 'Data fetching, filtering, sorting, pagination, state management',
		},
		{
			name: 'katlux-presets',
			file: 'katlux-presets/SKILL.md',
			description: 'Preset system, creating custom presets, runtime switching, KLayout slot forwarding',
			whenToUse: 'Visual theming, design customization, layout architecture',
		},
		{
			name: 'katlux-tokens',
			file: 'katlux-tokens/SKILL.md',
			description: 'CSS custom properties and design tokens reference',
			whenToUse: 'Writing styles, overriding CSS variables',
		},
	]

	const rows = SKILLS.map(
		(s) => `| [${s.name}](${s.name}/SKILL.md) | ${s.description} | ${s.whenToUse} |`,
	).join('\n')

	const content = `# Katlux Toolkit: Skills Index

> [!NOTE]
> This file is **auto-generated** by \`npx @katlux/toolkit katlux-add-ref\`.
> Do not edit manually — re-run the command to update.

## Available Skills

Load only the skill(s) relevant to your current task to minimize token usage.

| Skill | Description | When to Use |
| --- | --- | --- |
${rows}

## How to Use

When working on a Katlux project, read the relevant skill file before writing code:
- Styling/theming task → read \`katlux-tokens\` and/or \`katlux-presets\`
- Adding a component → read \`katlux-components\`
- Data fetching/providers → read \`katlux-providers\`
- Project setup/config → read \`katlux-config\`
`

	setResponseHeader(event, 'Content-Type', 'text/plain; charset=utf-8')
	setResponseHeader(event, 'Cache-Control', 'public, max-age=60, s-maxage=300, stale-while-revalidate=60')
	return content
})
