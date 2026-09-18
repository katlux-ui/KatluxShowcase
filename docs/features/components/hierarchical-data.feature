@showcase @components @tree @hierarchical
Feature: Hierarchical Data Components (/components/tree, treeview, treepicker)
  As a developer building folder explorers and organizational charts
  I want to represent recursive parent-child tree data with expand/collapse, selection, and multi-column views
  So that users can navigate and pick items from complex nested hierarchies

  # ---------------------------------------------------------
  # Tree Component
  # ---------------------------------------------------------
  Scenario: Expand and collapse tree nodes (/components/tree)
    Given the user navigates to "/components/tree"
    And a hierarchical tree with nested nodes is displayed
    When the user clicks the expand chevron on the root node "Documents"
    Then the child nodes "Work", "Personal", and "Archive" become visible
    When the user clicks the chevron again
    Then the child nodes are collapsed and hidden

  # ---------------------------------------------------------
  # TreeView (Multi-column Tree Grid)
  # ---------------------------------------------------------
  Scenario: TreeView multi-column grid with selection (/components/treeview)
    Given the user navigates to "/components/treeview"
    When the multi-column TreeView renders
    Then columns for "Name", "Size", "Type", and "Modified Date" are aligned in grid rows
    When the user checks the checkbox on "Project Folder"
    Then all descendant files under "Project Folder" are automatically cascade-selected
    And the intermediate parent displays an indeterminate checkbox state

  # ---------------------------------------------------------
  # TreePicker (Dropdown Hierarchical Selector)
  # ---------------------------------------------------------
  Scenario: Selecting a node from TreePicker dropdown (/components/treepicker)
    Given the user navigates to "/components/treepicker"
    When the user clicks the TreePicker trigger input
    Then a floating dropdown containing the hierarchical tree structure opens
    When the user expands "Engineering" and clicks "Frontend Team"
    Then the dropdown closes
    And the input display shows "Frontend Team"
    And the modelValue binds the selected node identifier
