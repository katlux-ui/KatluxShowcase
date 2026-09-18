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
    When 5 concurrent UI widgets request the same data resource "/api/config" at the same instant
    Then the RequestProvider collapses all 5 calls into a single underlying HTTP call
    And all 5 promises resolve with the identical response data once received

  # ---------------------------------------------------------
  # Request Queue
  # ---------------------------------------------------------
  Scenario: Priority request throttling and queue concurrency (/providers/request/request-queue)
    Given the user navigates to "/providers/request/request-queue"
    And maximum concurrent requests is configured to 2
    When 10 tasks are submitted with priorities ranging from 1 to 5
    Then only 2 requests are executed in parallel at any moment
    And high-priority tasks (priority 5) jump ahead in the queue before lower-priority tasks

  # ---------------------------------------------------------
  # Request Provider Registry
  # ---------------------------------------------------------
  Scenario: Global provider lookup by registry name (/providers/request/request-provider-registry)
    Given the user navigates to "/providers/request/request-provider-registry"
    When a provider is registered under key "userProfileProvider"
    Then any component can access the singleton instance via the registry without prop-drilling
