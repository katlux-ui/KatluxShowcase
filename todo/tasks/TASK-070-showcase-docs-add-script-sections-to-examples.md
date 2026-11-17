# [TASK-070] Add Script Setup Sections to Component Examples Across Showcase Docs

- **Status**: `[ ] TODO`
- **Priority**: `P2 (Medium)`
- **Target Milestone**: `v0.3.0-alpha`
- **Component / Package**: `apps/showcase` (`pages/components/**`)
- **Related Files**:
  - `apps/showcase/pages/components/*.vue`
  - `apps/showcase/components/ShowcaseViewer.vue`
- **Assignee**: Unassigned

---

## 1. Description
Currently, across the component documentation pages (`apps/showcase/pages/components/*.vue`), the `ShowcaseViewer` code tabs provide only the template snippet (e.g. Pug/HTML template markup). 

Users inspecting the code examples cannot readily copy-paste or implement the example because reactive state (`ref`, `reactive`), imported providers (e.g. `CFlatClientDataProvider`), options lists, method handlers (`openModal`, `cancel`, event listeners), and external type declarations are omitted from the code usage block.

To provide a complete developer experience, all showcase examples must include both the **template** and the **associated `<script setup lang="ts">`** section required to run the example.

---

## 2. Requirements & Scope

1. **Include Associated `<script>` Code**:
   - For every example in `ShowcaseViewer` with a `#code` slot (or adding `#code` where missing):
     - Display the required `<script setup lang="ts">` code block (or unified SFC sample with `<script>` and `<template>`) containing:
       - Imports from `vue` (e.g. `ref`, `computed`, `reactive`).
       - Imports from `@katlux/toolkit` and `@katlux/providers` (e.g. data providers, interfaces).
       - State variables, data models, providers, and event handler functions referenced in that template slice.
2. **Accurate & Isolated Snippets**:
   - The script code should only include what is necessary to run the specific example, avoiding irrelevant global state from the docs page.
3. **ShowcaseViewer & CodeBlock Integration**:
   - Ensure `CodeBlock` or `ShowcaseViewer` formatting cleanly presents the script snippet alongside or within the code view (e.g., standard Vue SFC structure with `<script setup lang="ts">` and `<template>`).
4. **Target Pages**:
   - Audit and update all component pages in `apps/showcase/pages/components/` (e.g., `modal.vue`, `datepicker.vue`, `button.vue`, `combobox.vue`, `datatable.vue`, `form.vue`, etc.).

---

## 3. Implementation Steps

1. **Audit ShowcaseViewer & Code Presentation**:
   - Review `ShowcaseViewer.vue` and `CodeBlock` to confirm syntax highlighting and tabs support for multi-block or unified Vue SFC examples (e.g., showing `<script setup lang="ts">` followed by `<template>`).
2. **Standardize Code Format**:
   - Establish the standard format for example code snippets across all showcase pages:
     ```html
     <script setup lang="ts">
       import { ref } from 'vue'
       // ... imports & variables needed for this example
     </script>

     <template>
       <!-- Example template code -->
     </template>
     ```
3. **Update Component Pages**:
   - Iterate through pages in `apps/showcase/pages/components/`.
   - Update each `ShowcaseViewer` `#code` block to include the corresponding script declarations.
4. **Verification**:
   - Verify that pages render properly without layout breakage in Nuxt.
   - Run `npm run ai:check` and ensure clean lint and build.

