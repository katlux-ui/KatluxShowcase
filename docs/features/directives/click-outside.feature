@showcase @directives @click-outside
Feature: Click-Outside Directive (/directives/click-outside)
  As an application user
  I want overlay menus and modals to dismiss when I click outside their perimeter
  So that dismissable floating surfaces don't linger on screen

  Background:
    Given the user navigates to "/directives/click-outside"

  Scenario: Clicking outside dismisses open popup
    Given a popup container is open with directive v-click-outside
    When the user clicks inside the boundaries of the popup
    Then the popup remains open
    When the user clicks anywhere on the document outside the popup container
    Then the popup triggers its dismiss callback and closes

  Scenario: Excluding specific trigger elements from click-outside boundary
    Given a toggle button has an ignore attribute or class for the click-outside handler
    When the user clicks the toggle button while the dropdown is open
    Then the dropdown toggles closed cleanly without double-trigger conflicts
