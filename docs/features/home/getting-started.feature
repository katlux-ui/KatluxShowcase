@showcase @home @getting-started
Feature: Getting Started Guide (/home/getting-started)
  As a developer new to Katlux
  I want a step-by-step onboarding guide explaining the architectural workflow
  So that I can configure my first project and understand the separation of concerns

  Background:
    Given the user navigates to "/home/getting-started"

  Scenario: User reads the core workflow and mental model
    Then the heading should display "Getting Started"
    And the page outlines the core steps:
      | Step Number | Step Title                     | Description                                           |
      | 1           | The TaskRecorder Application   | Overview of picking dates and tracking tasks          |
      | 2           | Core Components Used           | KGrid, KPanel, KDatePicker, KCalendar, KTextbox       |
      | 3           | The Template Structure         | Split layout with form and monthly calendar view      |
      | 4           | The Application Logic          | Date formatting, filtering, and reactive markedDays   |

  Scenario: User interacts with the live interactive demo on the getting started page
    Given the page contains a live preview of a basic Katlux form
    When the user types "Admin User" into the sample textbox
    Then the reactive output updates to display "Admin User"
    And clicking the "Reset" button clears the input value
