@showcase @providers @cache-providers
Feature: Cache Providers (/providers/cache)
  As a web architect
  I want diverse caching strategies (Memory, LocalStorage, IndexedDB, Cookie, Session, Application)
  So that API queries and expensive operations are cached efficiently with TTL and invalidation

  Background:
    Given the user navigates to "/providers/cache"

  Scenario Outline: Data caching across different client and server storage targets
    When a data request is executed using strategy "<Strategy>"
    Then the first request hits the source endpoint
    And writes the response payload to storage "<StorageTarget>" with key "<CacheKey>"
    When the same request is triggered again within TTL duration
    Then the data is retrieved directly from "<StorageTarget>" without a network request
    And response time is near-instantaneous (< 5ms)

    Examples:
      | Strategy    | StorageTarget  | CacheKey              |
      | Memory      | In-Memory Map  | users_list_page_1     |
      | LocalStorage| LocalStorage   | app_products_cache    |
      | IndexedDB   | IndexedDB DB   | large_dataset_store   |
      | Cookie      | Browser Cookie | user_session_pref     |
      | Session     | SessionStorage | wizard_step_data      |

  Scenario: Cache invalidation on mutation or hard refresh
    Given cached entries exist in the provider
    When the user triggers a "Hard Refresh (Bust Cache)" action
    Then all cached entries for that key are cleared
    And the subsequent query dispatches an actual network request to re-fetch live data
