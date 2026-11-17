@showcase @components @inputs
Feature: Form Inputs Showcase (/components/textbox, textarea, masktextbox, composite-input)
  As a developer building data-entry interfaces
  I want to test text-based input components with mask formatting, clear buttons, and composite layouts
  So that users can enter structured data with immediate validation and ergonomic helpers

  # ---------------------------------------------------------
  # Textbox Component
  # ---------------------------------------------------------
  Scenario: User types and clears text in KTextbox (/components/textbox)
    Given the user navigates to "/components/textbox"
    When the user types "Katlux Enterprise" into a textbox with showClear enabled
    Then the input value equals "Katlux Enterprise"
    And a clear icon is visible inside the input field
    When the user clicks the clear icon
    Then the input value becomes empty ""
    And the clear icon disappears

  # ---------------------------------------------------------
  # Textarea Component
  # ---------------------------------------------------------
  Scenario: User enters multiline text in KTextarea (/components/textarea)
    Given the user navigates to "/components/textarea"
    When the user enters 4 lines of description into KTextarea
    Then the bound modelValue preserves all newline characters
    And auto-resize dynamically adjusts the height if autoResize is enabled

  # ---------------------------------------------------------
  # Masked Textbox Component
  # ---------------------------------------------------------
  Scenario Outline: User enters formatted inputs into KMaskTextbox (/components/masktextbox)
    Given the user navigates to "/components/masktextbox"
    When the user types raw digits "<RawInput>" into a mask textbox with pattern "<MaskPattern>"
    Then the formatted value should display as "<FormattedOutput>"

    Examples:
      | MaskPattern         | RawInput         | FormattedOutput     |
      | (999) 999-9999      | 5551234567       | (555) 123-4567      |
      | 9999 9999 9999 9999 | 1234567890123456 | 1234 5678 9012 3456 |
      | DD/MM/YYYY          | 31122026         | 31/12/2026          |

  # ---------------------------------------------------------
  # Composite Input Component
  # ---------------------------------------------------------
  Scenario: User configures composite input with prefix dropdown and text input (/components/composite-input)
    Given the user navigates to "/components/composite-input"
    When the user selects country code "TR" from the composite prefix dropdown
    And enters "5551112233" into the telephone field
    Then the emitted composite payload combines the prefix "TR" and number "5551112233"
