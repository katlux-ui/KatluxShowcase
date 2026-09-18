@showcase @home @community
Feature: Community Hub (/community)
  As an open-source contributor or user of Katlux
  I want to find community links, discussion forums, and collaboration channels
  So that I can ask questions, report issues, and interact with the maintainers

  Background:
    Given the user navigates to "/community"

  Scenario: User locates community discussion links
    Then the heading displays "Community"
    And the introductory text displays "Welcome to the Katlux Community!"
    And a panel for "💬 GitHub Discussions" is visible
    And a link to "https://github.com/katlux-ui/KatluxShowcase/discussions" is present with target "_blank"
