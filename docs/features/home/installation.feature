@showcase @home @install
Feature: Installation and Setup Guide (/home/install)
  As an engineer integrating Katlux into a Vue 3 or Nuxt 3 project
  I want equal first-class installation instructions for both Vue 3 (Vite) and Nuxt 3 (SSR)
  So that I can set up dependencies, auto-imports, and framework configuration correctly

  Background:
    Given the user navigates to "/home/install"

  Scenario: User views Vue 3 (Vite) setup tab
    When the user views the "Vue 3 (Vite)" tab
    Then the page displays the Vite scaffold command "npm create vite@latest my-katlux-app -- --template vue-ts"
    And the page displays the package install command "npm install @katlux/toolkit@alpha"
    And the page displays "vite.config.ts" registering "katlux(" and "main.ts" registering "createKatlux("

  Scenario: User views Nuxt 3 Quick Start tab
    When the user clicks the "Nuxt 3 (SSR)" tab
    And the user views the "Quick Start" tab
    Then the page displays the Nuxt CLI initialization command "npx nuxi@latest init my-katlux-app"
    And the page displays the package install command "npm install @katlux/toolkit@alpha"
    And the page displays the module configuration for "nuxt.config.ts" registering "@katlux/toolkit"

  Scenario: User switches to Nuxt 3 Production Setup tab
    When the user clicks the "Nuxt 3 (SSR)" tab
    And the user clicks the "Production Setup" tab
    Then the active tab displays the production-grade installation command containing:
      | Package Name              |
      | @katlux/toolkit           |
      | @katlux/providers         |
      | @katlux/preset-modern     |
      | @katlux/block-ecommerce   |
      | @katlux/block-charts      |
    And the page shows advanced "nuxt.config.ts" options including build transpile and optimizeDeps
