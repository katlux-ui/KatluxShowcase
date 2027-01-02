@showcase @home
Feature: Landing Page Showcase (/)
  As a developer exploring Katlux
  I want to view the landing page with its hero banner, core pillars, and quick navigation links
  So that I understand what Katlux is and how to get started

  Background:
    Given the user navigates to the showcase root "/"

  Scenario: User views the hero section and calls to action
    Then the page title should display "Katlux"
    And the subtitle should describe "A robust, environment-agnostic ecosystem for Vue 3 and Nuxt 3"
    And the page displays an "Install" primary button linking to "/home/install"
    And the page displays a "Getting Started" button linking to "/home/getting-started"

  Scenario: User explores the three core architectural pillars
    Then the page should present the three core pillars:
      | Pillar Title             | Icon | Link           |
      | Component Presets        | 🎨   | /presetting    |
      | Data & Cache Providers   | 🔄   | /providers     |
      | Layout Blocks            | 🧱   | /blocks        |
    When the user clicks the "Explore Presets" button
    Then the browser navigates to "/presetting"

  Scenario: User navigates directly to component showcase from home page
    When the user clicks the "Getting Started" button in the hero banner
    Then the browser navigates to "/home/getting-started"
