@showcase @home @install
Feature: Installation and Setup Guide (/home/install)
  As an engineer integrating Katlux into a Nuxt 3 project
  I want comprehensive installation instructions for both quickstart and production
  So that I can set up dependencies, auto-imports, and module configurations correctly

  Background:
    Given the user navigates to "/home/install"

  Scenario: User views Quick Start tab
    When the user views the "Quick Start" tab
    Then the page displays the Nuxt CLI initialization command "npx nuxi@latest init my-katlux-app"
    And the page displays the package install command "npm install @katlux/toolkit@alpha"
    And the page displays the module configuration for "nuxt.config.ts" registering "@katlux/toolkit"

  Scenario: User switches to Production Setup tab
    When the user clicks the "Production Setup" tab
    Then the active tab displays the production-grade installation command containing:
      | Package Name              |
      | @katlux/toolkit           |
      | @katlux/providers         |
      | @katlux/preset-modern     |
      | @katlux/block-ecommerce   |
      | @katlux/block-charts      |
    And the page shows advanced "nuxt.config.ts" options including build transpile and optimizeDeps
