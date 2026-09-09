@showcase @directives @validation
Feature: Form Validation Directive and States (/directives/validation)
  As a form developer
  I want real-time validation feedback, state badges (success, warning, error), and reactive validationText
  So that users are guided to fill out forms accurately with clear explanations

  Background:
    Given the user navigates to "/directives/validation"

  # ---------------------------------------------------------
  # Required Field Validation
  # ---------------------------------------------------------
  Scenario: Real-time required field validation
    When the user leaves the "Full Name" textbox empty and blurs the field
    Then the textbox displays an "error" border color
    And the validation message displays "This field is required"
    When the user types "Grace Hopper" into the field
    Then the validation state switches to "success"
    And the validation text changes to "Name is valid"

  # ---------------------------------------------------------
  # Semantic Validation States
  # ---------------------------------------------------------
  Scenario Outline: Displaying semantic validation status indicators
    When an input enters state "<State>" with message "<Message>"
    Then the input borders and icons reflect the "<State>" theme
    And the helper text beneath the input reads "<Message>"

    Examples:
      | State   | Message                               |
      | success | Input is valid                        |
      | warning | Password strength is medium           |
      | error   | Invalid email address format          |

  # ---------------------------------------------------------
  # Asynchronous Server Validation
  # ---------------------------------------------------------
  Scenario: Debounced asynchronous username uniqueness check
    When the user types "admin" into the unique username input
    Then a debounced loader icon appears inside the input
    When the async check resolves with conflict
    Then the state switches to "error"
    And the validationText shows "Username is already taken"
