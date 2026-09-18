# Katlux Showcase - Living Documentation (BDD Specifications)

This directory houses the comprehensive, living specifications of the Katlux Showcase application written in **Gherkin standard** format (`.feature` files).

These specifications serve a dual purpose:
1. **Human Documentation**: Clearly define what every single page and component in the Katlux ecosystem does, how users interact with it, and what outcomes are expected.
2. **Automated BDD Testing**: Fully compatible with modern BDD test runners (such as Playwright-BDD, Cucumber.js, or Cypress Cucumber Preprocessor) to enable end-to-end acceptance testing.

---

## Directory & Feature Map

```
docs/
├── README.md                                          # Master specification index (this file)
└── features/
    ├── home/
    │   ├── landing-page.feature                       # / (Home & ecosystem introduction)
    │   ├── getting-started.feature                    # /home/getting-started (Quick start guide)
    │   ├── installation.feature                       # /home/install (Package installation)
    │   ├── taskrecorder.feature                       # /home/taskrecorder (1M rows virtualization)
    │   └── community.feature                          # /community (Discord, GitHub, contributions)
    ├── components/
    │   ├── buttons.feature                            # /components/button (KButton variants & sizes)
    │   ├── form-inputs.feature                        # /components/textbox, textarea, masktextbox, composite-input
    │   ├── selection-controls.feature                 # /components/combobox (Virtual scroll), checkbox, radiobox, slider
    │   ├── data-display.feature                       # /components/datatable, dataIterator, gantt
    │   ├── hierarchical-data.feature                  # /components/tree, treeview, treepicker
    │   ├── date-time.feature                          # /components/calendar, datepicker, datetimepicker, hourpicker
    │   ├── layout-containers.feature                  # /components/grid, panel, accordion, tabs, multitabs
    │   ├── overlays-dialogs.feature                   # /components/modal, dropdown, contextmenu, tooltip
    │   └── feedback-status.feature                    # /components/alert, loader, toast, icon
    ├── blocks/
    │   ├── charts.feature                             # /blocks/charts (Line, Bar, Area, Pie, Heatmap, Scatter)
    │   └── ecommerce.feature                          # /blocks/ecommerce/product-list (Grid/List layouts)
    ├── providers/
    │   ├── data-providers.feature                     # /providers/data (Flat/Tree, Client/Server, API)
    │   ├── cache-providers.feature                    # /providers/cache (Memory, LocalStorage, IndexedDB, etc.)
    │   └── request-providers.feature                  # /providers/request (Deduplication, Queue, Registry)
    ├── presetting/
    │   └── presets-and-theming.feature                # /presetting (Presets, dynamic switching, tokens)
    ├── directives/
    │   ├── validation.feature                         # /directives/validation (Real-time form validation)
    │   └── click-outside.feature                      # /directives/click-outside (Dismissable overlays)
    └── developers/
        └── developer-guides.feature                   # /developers (i18n, Presets, Providers, Toolkit)
```

---

## Gherkin Standard Conventions

All `.feature` files in this repository strictly adhere to standard BDD syntax:

- **Feature**: Clear title and route identifier with an Agile User Story (`As a... / I want... / So that...`).
- **Tags**: Categorization tags (e.g. `@showcase`, `@components`, `@combobox`, `@providers`, `@virtual-scroll`) for execution filtering.
- **Background**: Preconditions shared across all scenarios on the page (e.g. navigation to the route).
- **Scenario**: Step-by-step business flow using `Given`, `When`, `Then`, and `And`.
- **Scenario Outline**: Data-driven parameterized testing with `Examples:` tables where multiple data variations apply.

---

## BDD Execution (Future Integration)

To run these features against the running Nuxt showcase application:

```bash
# Example with Playwright-BDD
npx bddgen && npx playwright test

# Tag-filtered run
npx playwright test --grep "@combobox"
```
