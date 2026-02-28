# @katlux/toolkit

Core UI toolkit and components for the Katlux framework.

## Setup

Add this to your Vite configuration:

```typescript
vite: {
	css: {
	  preprocessorOptions: {
		scss: {
		  additionalData: `
		  @use "@/packages/katlux-toolkit/templates/default/assets/scss/index.scss" as *;
		  `,
		},
	  },
	},
},
```

## Trademark Policy

The code in this repository is completely free and open-source under the MIT License. 
However, **Katlux™** and the Katlux logo are unregistered trademarks of the Katlux project. 

To protect our users from fraud, you may not use the "Katlux" name or logo to brand your own modified forks, derivative works, or malicious distributions without explicit permission. You are, however, completely free to state "Built with Katlux" in your projects!