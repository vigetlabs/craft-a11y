# Viget A11y Checker for Craft CMS

A Craft CMS 5.x plugin that adds one-click accessibility scanning to entry edit pages. It loads a tokenized preview of the entry in a hidden iframe, runs [axe-core](https://github.com/dequelabs/axe-core) (WCAG 2.1 AA), and displays results directly in the control panel.

![Sidebar showing 1 critical violation](docs/screenshots/sidebar-violations.png)

![Slideout panel with violation details](docs/screenshots/slideout-results.png)

## Features

- **One-click scanning** from the entry sidebar — works with live, disabled, and draft entries
- **axe-core v4.11.1** (WCAG 2.1 AA) runs against a tokenized preview URL
- **Results in the sidebar** with violation counts grouped by impact (critical, serious, moderate, minor)
- **Slideout panel** with full violation details: affected elements, failure summaries, "Learn more" links, and a collapsible list of passed rules
- **No external requests** — axe-core is vendored and lazy-loaded on first scan

![Sidebar showing no violations found](docs/screenshots/sidebar-pass.png)

## Requirements

- Craft CMS 5.x
- PHP 8.2+

## Installation

```bash
composer require viget/craft-a11y-checker
php craft plugin/install viget-a11y-checker
```

## Usage

1. Open any entry that has a preview URL configured
2. Click **Check Accessibility** in the sidebar
3. Review the results — click the summary to open the full slideout report

The plugin generates a short-lived preview token so it can scan the entry exactly as it would appear on the frontend, including unpublished drafts and disabled entries.

## Development

This repo includes a full Craft CMS installation in `craft-install/` for local development with [DDEV](https://ddev.readthedocs.io/).

```bash
ddev start
ddev exec -d /var/www/html/craft-install composer install
ddev craft migrate/all
```

The plugin is loaded via a Composer path repository (symlink), so changes to `src/` are reflected immediately.
