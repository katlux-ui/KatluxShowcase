@showcase @components @combobox @selection
Feature: Selection Controls Showcase (/components/combobox, checkbox, radiobox, slider, rangeslider)
  As a web developer
  I want to interact with selection controls, sliders, and high-performance virtual comboboxes
  So that users can choose values efficiently from both small and massive datasets

  # ---------------------------------------------------------
  # Combobox Single Select & Multi Select
  # ---------------------------------------------------------
  Scenario: Single select with auto-close on selection (/components/combobox)
    Given the user navigates to "/components/combobox"
    When the user clicks the single-select combobox dropdown trigger
    Then the dropdown menu opens with available options
    When the user clicks the option "Apple"
    Then the dropdown menu closes automatically
    And the combobox display shows "Apple"
    And the bound modelValue equals "Apple"

  Scenario: Multi-select with search filtering (/components/combobox)
    Given the user navigates to "/components/combobox"
    When the user opens the multi-select combobox
    And types "Banana" into the search input
    Then only matching options containing "Banana" are displayed in the list
    When the user checks "Banana"
    Then the combobox shows 1 selected item
    And the dropdown menu remains open for further selections

  Scenario: Virtual Scrolling & Virtual Pagination with 500 items (/components/combobox)
    Given the user navigates to "/components/combobox"
    And views the "Virtual Scrolling & Virtual Pagination" showcase section
    And the combobox is connected to a CFlatClientDataProvider with 500 items and pageSize 20
    When the user opens the virtual combobox dropdown
    Then the dropdown viewport initializes with a virtual container
    And only approximately 15 to 20 DOM nodes are mounted despite having 500 total records
    When the user scrolls the virtual list to the bottom
    Then the provider automatically fetches page 2
    And the virtual viewport smoothly slides to display the newly visible window of items
    And no DOM bloat occurs

  # ---------------------------------------------------------
  # Checkbox & Radiobox
  # ---------------------------------------------------------
  Scenario: User toggles boolean checkbox states (/components/checkbox)
    Given the user navigates to "/components/checkbox"
    When the user clicks an unchecked checkbox
    Then the checkbox state changes to checked
    And its bound boolean modelValue updates to true
    When the user clicks the checkbox again
    Then the checkbox state changes to unchecked and modelValue updates to false

  Scenario: User selects a single radio option from a group (/components/radiobox)
    Given the user navigates to "/components/radiobox"
    When the user clicks radio button "Custom Colored Label"
    Then "Custom Colored Label" becomes selected
    And previously selected "Standard Radiobox" becomes unselected

  # ---------------------------------------------------------
  # Slider & RangeSlider
  # ---------------------------------------------------------
  Scenario: User drags slider to select a scalar value (/components/slider)
    Given the user navigates to "/components/slider"
    When the user drags the slider thumb from 20 to 65
    Then the slider value updates to 65
    And the tooltip reflects "65"

  Scenario: User adjusts dual-handle range slider (/components/rangeslider)
    Given the user navigates to "/components/rangeslider"
    When the user drags the lower handle to 10 and the upper handle to 80
    Then the bound modelValue updates to [10, 80]
    And the highlighted track spans between 10% and 80%
