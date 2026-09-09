@showcase @blocks @ecommerce
Feature: E-Commerce Product List Block (/blocks/ecommerce/product-list)
  As an online retail application developer
  I want a complete product catalog block supporting grid and list layouts, custom slot templates, and purchase actions
  So that shoppers can browse, filter, and buy items with a refined storefront experience

  Background:
    Given the user navigates to "/blocks/ecommerce/product-list"

  Scenario: Switching between Grid and List layouts
    Given the product list renders 6 merchandise items
    When the user clicks the "List Layout" button in the controls panel
    Then the items transition from a multi-column card grid to a single-column horizontal list
    When the user clicks the "Grid Layout" button
    Then the items revert back to a 3-column responsive card layout

  Scenario: Custom scoped slot templating
    When the user inspects the "Custom Item Template (Slot)" showcase section
    Then each product item renders a custom card with "New" badge, formatted USD price, and a green "Buy Now" button

  Scenario: Triggering Buy Now action
    When the user clicks "Buy Now" on the item "Smart Noise-Canceling Headphones"
    Then a notification confirmation or toast is triggered indicating item added to cart
