@showcase @blocks @charts
Feature: Interactive Chart Blocks (/blocks/charts)
  As an analytics dashboard developer
  I want pre-composed visualization chart blocks for line, bar, area, pie, heatmap, and scatter data
  So that I can deliver data metrics with responsive layouts and hover tooltips

  Background:
    Given the user navigates to "/blocks/charts"

  Scenario Outline: Rendering different chart visualizations
    When the user navigates to the chart page "/blocks/charts/<ChartType>"
    Then an interactive SVG/Canvas "<ChartType>" chart is rendered
    When the user hovers over a data point or series segment
    Then a tooltip displays the series label and numerical value
    And the chart responds responsively when resizing the container

    Examples:
      | ChartType |
      | line      |
      | bar       |
      | area      |
      | pie       |
      | heatmap   |
      | scatter   |

  Scenario: Dynamic time-series filtering on line chart
    Given the user navigates to "/blocks/charts/line"
    When the user selects the date range filter "Last 30 Days"
    Then the line chart updates its X-axis scale and plots 30 data points
    And smooth transition animations interpolate the curve

  Scenario: Mouse wheel navigation with modifier keys on zoomable charts
    Given the user is viewing an interactive chart with "wheelNavigation" enabled (default true)
    When the user scrolls the mouse wheel over the chart without holding any modifier keys
    Then the browser page scrolls normally without being blocked
    When the user holds the "Ctrl" key and scrolls the mouse wheel up
    Then the chart zooms in smoothly around the cursor anchor position
    When the user holds the "Ctrl" key and scrolls the mouse wheel down
    Then the chart zooms out smoothly
    When the user holds the "Shift" key and scrolls the mouse wheel
    Then the chart pans backward or forward across the data axis
    When the chart is configured with ":wheelNavigation='false'"
    Then mouse wheel scrolling over the chart never zooms or pans, preserving standard page scrolling
