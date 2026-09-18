@showcase @providers @data-providers
Feature: Data Providers (/providers/data)
  As a full-stack engineer
  I want standard Flat and Tree DataProviders with client-side and server-side modes
  So that UI components can consume paginated, sorted, and filtered data through a unified interface

  # ---------------------------------------------------------
  # Flat Client-Side Data Provider
  # ---------------------------------------------------------
  Scenario: Client-side sorting and pagination (/providers/data/flat-client-side)
    Given the user navigates to "/providers/data/flat-client-side"
    And a CFlatClientDataProvider is loaded in-memory with 100 items and pageSize 10
    When the provider requests page 3
    Then items with indices 21 to 30 are returned synchronously
    And totalPages equals 10
    And totalRecords equals 100

  # ---------------------------------------------------------
  # Flat Server-Side & API Data Provider
  # ---------------------------------------------------------
  Scenario: Server-side query parameter generation (/providers/data/flat-api-server-side)
    Given the user navigates to "/providers/data/flat-api-server-side"
    And the provider is configured with endpoint "/api/users"
    When the user applies filter "role=admin" and sorts by "created_at" descending
    Then an HTTP GET request is dispatched to "/api/users?page=1&pageSize=10&sort=created_at&order=desc&role=admin"
    And the loading state emits true during the network request

  # ---------------------------------------------------------
  # Tree Data Provider (Hierarchical)
  # ---------------------------------------------------------
  Scenario: Tree node lazy loading (/providers/data/tree-api-server-side)
    Given the user navigates to "/providers/data/tree-api-server-side"
    When a root tree node with ID "folder-42" is expanded
    Then the tree data provider sends a child request with parentId "folder-42"
    And once resolved, the child nodes are injected into "folder-42" without reloading the rest of the tree
