@showcase @presetting
Feature: Presetting System (/presetting)
  As a design systems architect
  I want declarative component presets, CSS custom property tokens, and multi-preset inheritance
  So that brand aesthetics can be applied globally without touching component markup

  Background:
    Given the user navigates to "/presetting"

  Scenario: Switching active presets at runtime
    Given the showcase application is loaded with the default preset
    When the user selects the "Modern" preset from the preset switcher
    Then all buttons, inputs, panels, and tables transition to modern border radii and refined shadow elevations
    When the user toggles dark mode
    Then CSS custom properties like "--bg-surface" and "--font-color" swap to their dark palette values

  Scenario: Exploring design tokens (/presetting/styling/tokens)
    Given the user navigates to "/presetting/styling/tokens"
    Then the design tokens table displays all token names, category groupings, and default CSS values:
      | Token Name               | Category | Default Value |
      | --primary-500            | Color    | #2563eb       |
      | --gap-md                 | Spacing  | 1rem          |
      | --border-radius-base     | Border   | 0.375rem      |
      | --font-family-base       | Font     | system-ui     |

  Scenario: Custom preset creation and scaffolding (/presetting/starting/creating)
    Given the user navigates to "/presetting/starting/creating"
    When the developer scaffolds a custom preset extending a base preset with the Katlux CLI
    Then the guide explains that any preset can be token-only without differentiating structural types
    And inheritance cascades dynamically via multi-preset activePreset configuration without copying files from the base preset
