@showcase @developers
Feature: Developer Documentation and Architecture Guides (/developers)
  As an internal contributor or toolkit developer
  I want architecture guides on i18n, Presets, DataProviders, and Showcase conventions
  So that code contributions adhere strictly to Katlux development standards

  Background:
    Given the user navigates to "/developers"

  # ---------------------------------------------------------
  # i18n Localization Engine
  # ---------------------------------------------------------
  Scenario: Localization standards with useKatluxI18n (/developers/i18n)
    Given the user navigates to "/developers/i18n"
    Then the guide mandates translation-first development using useKatluxI18n
    And hardcoded UI strings are strictly forbidden
    And fallback translation keys are demonstrated

  # ---------------------------------------------------------
  # Presets Architecture
  # ---------------------------------------------------------
  Scenario: Presets and Theming guidelines (/developers/presets)
    Given the user navigates to "/developers/presets"
    Then the guide explains the three preset layers:
      | Layer                    | Responsibility                                      |
      | Design Token             | CSS custom properties for colors, radii, typography |
      | _tokens.scss             | CSS Custom Property definitions                     |
      | _components.scss         | Component style overrides                           |

  # ---------------------------------------------------------
  # Providers Contracts
  # ---------------------------------------------------------
  Scenario: DataProvider contracts and lifecycle (/developers/providers)
    Given the user navigates to "/developers/providers"
    Then the guide documents the ADataProvider abstract contract
    And details the lifecycle methods:
      | Method          | Purpose                                               |
      | loadPageData    | Retrieve a single page of records                     |
      | setFilter       | Apply criteria and reset page index to 1              |
      | setCurrentPage  | Switch active page index                              |
      | refresh         | Invalidate cache and trigger immediate reload         |
