@showcase @components @button
Feature: Button Component Showcase (/components/button)
  As a frontend developer
  I want to interactively inspect and test KButton variants, sizes, and states
  So that I can trigger actions with appropriate visual hierarchy in my application

  Background:
    Given the user navigates to "/components/button"

  Scenario: User tests visual color variants of KButton
    Then buttons of the following types should be rendered:
      | Type      | Expected Class / Role |
      | primary   | k-button--primary     |
      | secondary | k-button--secondary   |
      | success   | k-button--success     |
      | danger    | k-button--danger      |
      | warning   | k-button--warning     |
      | info      | k-button--info        |
      | light     | k-button--light       |
      | dark      | k-button--dark        |
    When the user hovers over a "primary" button
    Then its background adjusts according to the active theme's hover state

  Scenario: User checks different button sizes
    Then buttons of sizes "small", "medium", and "large" are displayed
    And the large button has greater padding and font size than the small button

  Scenario: User interacts with a disabled button
    Given a KButton with prop disabled set to true
    When the user attempts to click the disabled button
    Then no click event is emitted
    And cursor displays as not-allowed

  Scenario: User triggers an asynchronous loading state
    Given a KButton configured with loading state
    When the user clicks the button
    Then the button displays a spinner indicator
    And the button is temporarily disabled to prevent duplicate submissions
