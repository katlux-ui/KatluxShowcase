@showcase @components @overlays
Feature: Overlays and Dialog Components (/components/modal, dropdown, contextmenu, tooltip)
  As an application user
  I want contextual overlays, modal dialogs, context menus, and tooltips
  So that I can view detailed options and confirm critical actions without leaving the current screen

  # ---------------------------------------------------------
  # Modal Component
  # ---------------------------------------------------------
  Scenario: Opening, backdrop click, and closing KModal (/components/modal)
    Given the user navigates to "/components/modal"
    When the user clicks "Open Confirmation Modal"
    Then the modal dialog animates into view centered on screen
    And a semi-transparent dark backdrop covers the background
    And body scrolling is locked
    When the user clicks the "Cancel" button or presses Escape
    Then the modal closes and backdrop fades out
    And background scroll is unlocked

  # ---------------------------------------------------------
  # Dropdown Component
  # ---------------------------------------------------------
  Scenario: Triggering floating dropdown menus (/components/dropdown)
    Given the user navigates to "/components/dropdown"
    When the user clicks the dropdown trigger button
    Then the floating popover menu opens anchored to the button
    When the user clicks anywhere outside the popover
    Then the dropdown closes via click-outside directive

  # ---------------------------------------------------------
  # Context Menu Component
  # ---------------------------------------------------------
  Scenario: Right-click contextual actions (/components/contextmenu)
    Given the user navigates to "/components/contextmenu"
    When the user right-clicks on the target area
    Then the custom context menu opens at the exact mouse cursor coordinates
    When the user clicks "Copy Link" from the menu
    Then the action is executed and the menu immediately closes

  # ---------------------------------------------------------
  # Tooltip Component
  # ---------------------------------------------------------
  Scenario: Hover and focus tooltips (/components/tooltip)
    Given the user navigates to "/components/tooltip"
    When the user hovers over an icon with a tooltip
    Then after a 200ms delay, the tooltip balloon appears with descriptive text
    When the user moves the mouse away
    Then the tooltip balloon disappears smoothly
