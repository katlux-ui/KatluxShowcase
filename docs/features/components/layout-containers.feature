@showcase @components @layout
Feature: Layout and Container Components (/components/grid, panel, accordion, tabs, multitabs)
  As a UI designer and frontend developer
  I want flexible grid layouts, collapsable panels, accordions, and tab containers
  So that application views are well-structured, responsive, and organized logically

  # ---------------------------------------------------------
  # Grid Layout Component
  # ---------------------------------------------------------
  Scenario: Responsive flex grid with direction, alignment, and gaps (/components/grid)
    Given the user navigates to "/components/grid"
    When a KGrid container is rendered with direction="row", gap="1.5rem", and justify="space-between"
    Then child items are spaced evenly with a 1.5rem margin or gap
    When the viewport width narrows below tablet breakpoint
    Then responsive grid columns wrap smoothly into stacked rows

  # ---------------------------------------------------------
  # Panel Component
  # ---------------------------------------------------------
  Scenario: Card-like structured container with KPanel (/components/panel)
    Given the user navigates to "/components/panel"
    When a KPanel renders with header, body, and footer slots
    Then the header shows the panel title with optional icons
    And the body contains the main card contents
    And the footer contains action buttons aligned according to slot configuration

  # ---------------------------------------------------------
  # Accordion Component
  # ---------------------------------------------------------
  Scenario: Collapsing and expanding accordion items (/components/accordion)
    Given the user navigates to "/components/accordion"
    When the accordion renders with 3 sections
    And section 1 is initially expanded
    When the user clicks the header of section 2
    Then section 2 expands to reveal its content
    And if singleExpand is true, section 1 collapses automatically

  # ---------------------------------------------------------
  # Tabs & MultiTabs Components
  # ---------------------------------------------------------
  Scenario: Tab switching and dynamic content rendering (/components/tabs)
    Given the user navigates to "/components/tabs"
    When the user clicks the "Configuration" tab button
    Then the "Configuration" tab becomes active with highlighted underline
    And the "General" tab content is hidden
    And the "Configuration" tab content is displayed

  Scenario: Grouped tab management in MultiTabs (/components/multitabs)
    Given the user navigates to "/components/multitabs"
    When the user interacts with hierarchical multi-tabs
    Then tab groups can be opened, closed, pinned, or reordered dynamically
