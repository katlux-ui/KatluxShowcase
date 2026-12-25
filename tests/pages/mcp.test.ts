import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import { getSectionForPath, getSectionLabel } from '~/utils/navigationTree'
import navigation from '~/assets/data/navigation.json'
import HomeIndexPage from '~/pages/index.vue'
import InstallPage from '~/pages/home/install.vue'
import DevelopersIndexPage from '~/pages/developers/index.vue'
import McpIndexPage from '~/pages/mcp/index.vue'
import McpCorePage from '~/pages/mcp/core.vue'
import McpHelperPage from '~/pages/mcp/helper.vue'
import McpWorkflowPage from '~/pages/mcp/workflow.vue'
import McpSetupPage from '~/pages/mcp/setup.vue'

const globalStubs = {
	NuxtLink: { props: ['to'], template: '<a :href="to"><slot /></a>' },
	KGrid: { template: '<div><slot /></div>' },
	KPanel: { template: '<div><slot name="header" /><slot /></div>' },
	KTabs: { template: '<div><slot /></div>' },
	KTabItem: { template: '<div><slot /></div>' },
	KButton: { template: '<button><slot /></button>' },
	CodeBlock: { template: '<pre><slot /></pre>' }
}

describe('Showcase /mcp Navigation, Pages & Install Docs (TASK-075 + TASK-072)', () => {
	it('maps /mcp routes in navigationTree and navigation.json', () => {
		expect(getSectionForPath('/mcp')).toBe('mcp')
		expect(getSectionForPath('/mcp/workflow')).toBe('mcp')
		expect(getSectionLabel('mcp')).toBe('MCP')

		const mcpMenu = navigation.mcp
		expect(mcpMenu).toBeDefined()
		expect(mcpMenu.map(item => item.path)).toEqual([
			'/mcp',
			'/mcp/core',
			'/mcp/helper',
			'/mcp/workflow',
			'/mcp/setup'
		])
	})

	it('renders /mcp index, core, helper, workflow, and setup pages cleanly', () => {
		for (const Comp of [McpIndexPage, McpCorePage, McpHelperPage, McpWorkflowPage, McpSetupPage]) {
			const wrapper = mount(Comp, { global: { stubs: globalStubs } })
			expect(wrapper.exists()).toBe(true)
			expect(wrapper.text().length).toBeGreaterThan(50)
		}

		const workflowText = mount(McpWorkflowPage, { global: { stubs: globalStubs } }).text()
		expect(workflowText).toContain('katlux_workflow_init')
		expect(workflowText).toContain('katlux_workflow_task')
		expect(workflowText).toContain('katlux_workflow_inspect')
		expect(workflowText).toContain('milestones')
		expect(workflowText).toContain('katlux-tasks')
		expect(workflowText).toContain('npm run tasks')
	})

	it('documents @katlux/mcp-helper in Full Ecosystem, @katlux/mcp-core in IDE configs, and @katlux/mcp-workflow as opt-in on install.vue', () => {
		const wrapper = mount(InstallPage, { global: { stubs: globalStubs } })
		const text = wrapper.text()
		expect(text).toContain('@katlux/mcp-helper@alpha')
		expect(text).toContain('@katlux/mcp-core@<version>')
		expect(text).toContain('@katlux/mcp-helper@<version>')
		expect(text).toContain('@katlux/mcp-workflow@<version>')
		expect(text).toContain('@katlux/mcp-workflow@alpha')
		expect(text).not.toContain('@katlux/mcp@0.1.0-alpha.24')
		expect(text).not.toContain('auto-discovers installed workspace plugins')

		const devWrapper = mount(DevelopersIndexPage, { global: { stubs: globalStubs } })
		expect(devWrapper.text()).toContain('@katlux/mcp-core')
		expect(devWrapper.text()).toContain('@katlux/mcp-helper')
		expect(devWrapper.text()).toContain('@katlux/mcp-workflow')
	})

	it('documents exact pinned companion MCP plugin configs on /mcp/setup and / without stale workspace auto-discovery or legacy @katlux/mcp@alpha', () => {
		const setupText = mount(McpSetupPage, { global: { stubs: globalStubs } }).text()
		expect(setupText).not.toContain('automatically discovers and mounts any @katlux/mcp-* plugins installed in your project')
		expect(setupText).not.toContain('@katlux/mcp-core@alpha')
		expect(setupText).toContain('@katlux/mcp-core@<version>')
		expect(setupText).toContain('@katlux/mcp-helper@<version>')
		expect(setupText).toContain('@katlux/mcp-workflow@<version>')
		expect(setupText).toContain('--plugin')
		expect(setupText).toContain('katlux-tasks')

		const homeText = mount(HomeIndexPage, { global: { stubs: globalStubs } }).text()
		expect(homeText).not.toContain('@katlux/mcp@alpha')
		expect(homeText).toContain('@katlux/mcp-core@<version>')
		expect(homeText).toContain('@katlux/mcp-helper@<version>')
		expect(homeText).toContain('@katlux/mcp-workflow@<version>')
	})
})
