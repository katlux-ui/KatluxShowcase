@showcase @home @why-katlux
Feature: Why Katlux Page (/home/why-katlux)
  As a developer evaluating Katlux
  I want a dedicated "Why Katlux" page explaining Katlux's architectural advantages
  So that I can evaluate how Katlux unifies UI, data providers, presets, encryption, and AI tooling

  Scenario: User reviews the five architectural advantages and primary links
    Given the user navigates to "/home/why-katlux"
    Then the heading should display "Why Katlux"
    And the Why Katlux page presents the five architectural advantages:
      | Pillar Title                              |
      | AI-Native, Context-Lean Engineering       |
      | Stacked Runtime Presets & White-Labeling  |
      | Unified ADataProvider & 7-Tier Caching    |
      | Native Zero-Dependency E2EE & Search      |
      | Cohesive Zero-Boilerplate DX & Blocks     |
    And the page displays a "Getting Started" button linking to "/home/getting-started"
    And the page displays a "Install Katlux" button linking to "/home/install"

  Scenario: User compares manual glue code against Katlux and inspects the capability matrix
    Given the user navigates to "/home/why-katlux"
    Then the Why Katlux comparison section shows "CAPIFlatServerDataProvider"
    When the user clicks the "Multi-Tenant Presets & Overrides" tab button
    Then the Why Katlux comparison section shows "katlux-active-preset"
    And the Why Katlux capability matrix compares "Stitched DIY Web Stack" and "Unified Katlux Stack"

  Scenario: Legacy or shorthand /why-katlux route redirects cleanly to /home/why-katlux
    Given the user navigates to "/why-katlux"
    Then the browser navigates to "/home/why-katlux"
    And the heading should display "Why Katlux"

  Scenario: User navigates to Why Katlux from the showcase landing page
    Given the user navigates to the showcase root "/"
    When the user clicks the "Why Katlux" button
    Then the browser navigates to "/home/why-katlux"
    And the heading should display "Why Katlux"
