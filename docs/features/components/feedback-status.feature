@showcase @components @feedback
Feature: Feedback and Status Components (/components/alert, loader, toast, icon)
  As an application user
  I want clear notifications, loading progress indicators, banner alerts, and iconography
  So that I am informed of system status, asynchronous tasks, errors, and successful operations

  # ---------------------------------------------------------
  # Alert Component
  # ---------------------------------------------------------
  Scenario Outline: Displaying contextual banner alerts (/components/alert)
    Given the user navigates to "/components/alert"
    When an alert with status "<Status>" is rendered
    Then the alert displays the "<Status>" theme color and associated icon
    And clicking the dismiss cross button closes the alert banner

    Examples:
      | Status  |
      | info    |
      | success |
      | warning |
      | danger  |

  # ---------------------------------------------------------
  # Loader Component
  # ---------------------------------------------------------
  Scenario: Displaying animated loading indicators (/components/loader)
    Given the user navigates to "/components/loader"
    When an operation triggers the KLoader component
    Then an animated SVG spinner is centered in the container
    And an optional loading label like "Fetching records..." is displayed below the spinner

  # ---------------------------------------------------------
  # Toast Notification Component
  # ---------------------------------------------------------
  Scenario: Triggering ephemeral toast notifications (/components/toast)
    Given the user navigates to "/components/toast"
    When the user clicks "Show Success Toast"
    Then a toast message floats in the top-right corner saying "Changes saved successfully"
    And after 4000ms the toast automatically dismisses and slides out of view

  # ---------------------------------------------------------
  # Icon Component
  # ---------------------------------------------------------
  Scenario: Rendering scalable SVG vector icons (/components/icon)
    Given the user navigates to "/components/icon"
    When icons with names "check", "close", "search", and "chevron-down" are rendered
    Then all icons inherit the current text color and font size seamlessly
