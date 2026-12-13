@showcase @components @datatable @data-display
Feature: Data Display Components (/components/datatable, dataIterator, gantt)
  As an application developer
  I want to display complex tabulated, iterated, and timeline data connected to standard DataProviders
  So that users can sort, filter, paginate, and perform bulk/row actions on datasets

  # ---------------------------------------------------------
  # Datatable Component
  # ---------------------------------------------------------
  Scenario: Filtering, sorting, and pagination in KDatatable (/components/datatable)
    Given the user navigates to "/components/datatable"
    And the datatable is bound to a client-side provider with visible fields "id", "name", and "email"
    When the user types "Alice" into the name search filter
    Then the datatable updates to show only rows matching "Alice"
    And the filtered count badge updates accordingly
    When the user clicks the "name" column header to sort ascending
    Then the rows are sorted alphabetically by name
    When the user clicks the Next Page button on the datatable pagination controls
    Then the datatable transitions to page 2

  Scenario: Row actions and bulk actions execution (/components/datatable)
    Given the user navigates to "/components/datatable"
    And the datatable has row actions ["Edit", "Delete"] and bulk actions ["Edit Selected", "Delete Selected"]
    When the user selects rows 1 and 2 using row checkboxes
    Then the bulk action toolbar becomes enabled
    When the user clicks the "Delete" row action on row 1
    Then a confirmation trigger or handler event is fired with row 1's entity

  # ---------------------------------------------------------
  # Data Iterator Component
  # ---------------------------------------------------------
  Scenario: Custom templating with KDataIterator (/components/dataIterator)
    Given the user navigates to "/components/dataIterator"
    And a KDataIterator is bound to a provider with 12 items
    When the user selects grid view with 3 columns
    Then 12 item cards are rendered matching the scoped slot template
    And built-in pagination or infinite scrolling allows navigation through remaining pages

  # ---------------------------------------------------------
  # Gantt Timeline Component
  # ---------------------------------------------------------
  Scenario: Timeline project visualization with KGantt (/components/gantt)
    Given the user navigates to "/components/gantt"
    When the Gantt chart renders with tasks and dependencies
    Then tasks are rendered as horizontal bars along the timeline axis
    And dependency connector lines link parent tasks to dependent child tasks
    When the user switches timeline zoom from "Days" to "Weeks"
    Then the time header scale adjusts to weekly intervals
