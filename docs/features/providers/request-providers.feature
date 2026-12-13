@showcase @providers @request-providers
Feature: Request Providers and Queue Management (/providers/request)
  As a systems developer
  I want request deduplication, priority queuing, and centralized provider registration
  So that redundant network round-trips are eliminated and high-priority queries execute first

  # ---------------------------------------------------------
  # Request Deduplication
  # ---------------------------------------------------------
  Scenario: Simultaneous duplicate requests are automatically deduplicated (/providers/request/request-provider)
    Given the user navigates to "/providers/request/request-provider"
    When 5 concurrent UI widgets request the same data resource "/api/exampleDataList" at the same instant
    Then the RequestProvider collapses all 5 calls into a single underlying HTTP call
    And all 5 promises resolve with the identical response data once received

  # ---------------------------------------------------------
  # Request Queue
  # ---------------------------------------------------------
  Scenario: Offline FIFO mutation queueing and dead-letter recovery (/providers/request/request-queue)
    Given the user navigates to "/providers/request/request-queue"
    And the offline request queue starts empty
    When 2 mutations and 1 failing mutation are enqueued
    Then the pending queue lists 3 queued operations in FIFO order
    When the user flushes the pending queue
    Then the failing mutation moves to the dead-letter queue and can be retried to the front

  # ---------------------------------------------------------
  # Request Provider Registry
  # ---------------------------------------------------------
  Scenario: Global provider lookup by registry tag (/providers/request/request-provider-registry)
    Given the user navigates to "/providers/request/request-provider-registry"
    When a provider is registered under tag "invoices"
    Then any component can access the singleton instance via the registry without prop-drilling
