# Katlux UI - New Components Implementation Plan

This document outlines the planning for the new components to be added to the Katlux ecosystem. **No implementation will be done at this stage.**

## 1. Product List Component
*   **Data Handling:** Will utilize standard `dataproviders` to fetch and manage data.
*   **Goal:** Provide a streamlined and efficient way to display lists of products.

## 2. Gantt Chart Component
*   **Data Handling:** Will utilize `tree dataproviders` to support hierarchical data structures.
*   **Structure:**
    *   Must support nested child processes.
    *   Will be built leveraging the existing `treeview` component via a custom template.
*   **Core Features:**
    *   **Move:** Drag and drop processes.
    *   **Resize:** Adjust the duration of tasks by dragging the edges.
    *   **Zoom In/Out:** Managed via a horizontal scrollbar. Zooming will strictly operate on the horizontal axis (time scale).
    *   **Pagination:** Will feature pagination identical to how the `treeview` component handles it.
*   **Risk & Alternative:**
    *   If the horizontal zooming mechanism significantly alters or breaks the nested `treeview` layout, an alternative structural solution will be required (pending user decision).

## 3. Chart Components Hierarchy
A comprehensive suite of data visualization charts will be implemented.
*   **Data Handling:** Will consider utilizing standard `dataproviders` to fetch and manage data for chart rendering.
*   **Chart Types Supported:**
    *   Line Chart
    *   Area Chart
    *   Pie Chart
    *   Bar Chart (Horizontal and Vertical)
    *   Clustered Bar Chart (Vertical and Horizontal). *Note: Standard bar charts may just be implemented as a clustered bar chart with a single cluster.*
    *   Stacked Bar Chart (Vertical)
    *   Scatter Plot Chart
    *   Heat Map (May include features for actual maps via SVG integration).
*   **Shared Features Across Charts:**
    *   Interactive `mouseover` states and informative `tooltips`.
    *   Specific data point `click` events for interactivity.
    *   Parametric export functionality allowing users to download the chart as `PNG` or `SVG`.

## 4. Theming and Presets
*   **Initial Scope:** Only the **default preset** will be developed for these components. Additional presets will be deferred to a later phase.
