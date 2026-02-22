# Migration Plan: Converting Local Nuxt Modules to npm Workspaces

This document outlines the strategy for moving the local Nuxt utility modules into proper npm workspace packages. This will prepare the packages for potential publishing on npm and automatically resolve the TypeScript alias integration issues.

## 1. Why We Are Doing This
Currently, Nuxt 3 has an auto-loading feature that scans the `modules/` folder. If it finds an `index.ts` inside one of the folders, it assumes it is a full Nuxt Module (expecting a `defineNuxtModule` default export) and attempts to execute it. This causes issues because packages like `@nui/providers` just export types and functions, they are not Nuxt modules.

By converting the project to use npm workspaces, we can move these packages out of the `modules/` directory into a `packages/` directory, resolving the Nuxt loading conflicts and simulating exactly how developers will use these libraries when published.

## 2. Migration Steps

### Step 1: Restructure the Directories
- Rename the `modules/` directory to `packages/`.
  - `/packages/nui-providers`
  - `/packages/nui-toolkit`
  - `/packages/nui-template-modern`

### Step 2: Configure npm Workspaces
- Update the root `package.json` to define the workspace to tell npm to link them:
  ```json
  "workspaces": [
    "packages/*"
  ]
  ```
- Run `npm install` from the root directory. This will symlink the packages into the root `node_modules` folder, allowing them to be resolved natively as `@nui/providers`, exactly as if they were `npm install`ed.

### Step 3: Package Configurations
- Ensure each package has the correct `main`, `types`, and `exports` fields in their individual `package.json` files.
- Add an `index.ts` file at the root of `packages/nui-providers` exporting the services so it resolves cleanly.

### Step 4: Cleanup `nuxt.config.ts`
- Remove all the custom path `alias` definitions for `@nui/providers`, `@nui/toolkit`, and `@nui/template-modern`.
- Update the `components` scanning paths from `~/modules/...` to `~/packages/...`.
- Update the `plugins` scanning paths from `~/modules/...` to `~/packages/...`.

## 3. Future Step: Creating Nuxt Modules for Publishing
If the intention is to publish `@nui/toolkit` and `@nui/template-modern` for other developers to consume, you will eventually want to bundle them as actual Nuxt Modules. Developer setup would look like this:

```bash
npm install @nui/toolkit @nui/template-modern 
```

```typescript
// nuxt.config.ts
export default defineNuxtConfig({
  modules: [
    '@nui/toolkit',
    '@nui/template-modern'
  ]
})
```
By doing this, the users will not need to configure the `components` or `plugins` array. The module code handles injecting the components and composables automatically using `@nuxt/kit`.
