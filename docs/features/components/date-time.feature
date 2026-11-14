@showcase @components @datetime
Feature: Date and Time Pickers (/components/calendar, datepicker, datetimepicker, hourpicker, hourselect)
  As an application user
  I want intuitive calendars and time selectors with localized formats, range selections, and marked days
  So that I can schedule events, select deadlines, and pick appointment slots accurately

  # ---------------------------------------------------------
  # Calendar Component
  # ---------------------------------------------------------
  Scenario: Month navigation and marked dates in KCalendar (/components/calendar)
    Given the user navigates to "/components/calendar"
    When the calendar renders the current month
    Then week headers "Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun" are visible
    When the user clicks the Next Month arrow button
    Then the displayed calendar advances to the next month
    And predefined marked days display with custom indicator badges or colors

  # ---------------------------------------------------------
  # DatePicker & DateTimePicker
  # ---------------------------------------------------------
  Scenario: User selects a date from KDatePicker (/components/datepicker)
    Given the user navigates to "/components/datepicker"
    When the user clicks the date input field
    Then the date picker popup opens
    When the user selects the 15th of the current month
    Then the popup closes
    And the input displays the formatted date "YYYY-MM-15"
    And the bound modelValue is updated

  Scenario: User selects combined date and time in KDateTimePicker (/components/datetimepicker)
    Given the user navigates to "/components/datetimepicker"
    When the user opens the date-time popup
    And selects date "2026-10-15"
    And sets time to "14:30"
    And closes the date-time popup
    Then the input shows "MM-15-YYYY 14:30"
    And the bound ISO date-time object reflects the selection

  # ---------------------------------------------------------
  # HourPicker & HourSelect
  # ---------------------------------------------------------
  Scenario: User selects time slot from KHourPicker & KHourSelect (/components/hourpicker, hourselect)
    Given the user navigates to "/components/hourpicker"
    When the user scrolls to hour "09" and minute "45"
    Then the time display reflects "09:45"
    When the user navigates to "/components/hourselect"
    And selects "10:00 - 11:00" from the time slot dropdown
    Then the selected slot value is emitted to the model
