# Brainstorm: Reusable Craft CMS Plugin Starter Repo

**Date:** 2026-02-13
**Status:** Complete
**Context:** This brainstorm captures patterns discovered while building the a11y checker plugin. The goal is to eventually extract this repo's scaffold into a reusable template.

---

## What We're Building

A GitHub template repository that provides a complete, working Craft CMS plugin development environment. The value prop: *clone, `ddev start`, visit URL, and you have a running Craft site with your plugin installed.*

### Target Audience

Start as an internal Viget tool. Clean up and open-source once proven through real plugin development.

### Extraction Trigger

Extract the starter repo from the a11y checker project once the a11y plugin reaches a stable V1. At that point, the scaffold patterns will have been validated through a real build. The extraction involves copying the repo structure, replacing all a11y-specific code with placeholder stubs, and writing a setup guide.

---

## Why This Matters

The Craft plugin development experience has friction:

1. **No running Craft instance** — The official `craft make plugin` generator creates plugin source but doesn't give you a working Craft install to test against.
2. **DDEV setup complexity** — Getting DDEV configured with the plugin at root and Craft in a subdirectory requires non-obvious settings (`composer_root`, `docroot` pointing to a subdirectory, etc.).
3. **Composer path wiring** — The two-tier `composer.json` setup with the path repository symlink is fiddly to get right.
4. **Testing setup** — No out-of-the-box test configuration for plugin testing.

This starter eliminates all of that. One `ddev start` and you're developing.

---

## Current Patterns to Preserve

These patterns are working in the a11y checker repo and should carry forward:

### Two-tier directory structure
```
repo-root/          (plugin package)
  src/              (plugin source, PSR-4 namespace)
  composer.json     (plugin metadata)
  craft-install/    (full Craft CMS app)
    composer.json   (requires plugin via path repository)
    vendor/plugin   -> symlink to repo root
    web/            (docroot)
```

### DDEV configuration
- `composer_root: "."` — Makes `ddev composer` operate on the plugin's root, not the Craft app
- `docroot: craft-install/web` — Serves Craft from the subdirectory
- `type: craftcms` — Gets Craft-specific DDEV features (craft CLI detection, etc.)

### Root `craft` CLI script
Bootstraps via `craft-install/bootstrap.php` so `ddev craft` works from the repo root. Essential for the `craftcms` DDEV type to work correctly.

### Path repository symlink
`craft-install/composer.json` lists `../` as a `type: path` repository. Composer installs the plugin as a symlink, so `src/` edits are reflected immediately.

### `.gitattributes` export-ignore
Development files (`.ddev/`, `craft-install/`, `tests/`, etc.) are excluded from Composer distribution archives so they don't ship to end users.

### Minimal Craft project config
Include only what `craft/install` generates — sites, site groups, `project.yaml`. No custom sections, fields, or content. A clean slate.

---

## Key Decisions

| Decision | Choice | Rationale |
|---|---|---|
| Audience | Internal first, open later | Prove through real use before polishing for public |
| DB setup | Project config only | Zero custom config. What you'd get from `craft/install` |
| Customization | Document find/replace for now | Interactive setup script is a future nice-to-have |
| Testing framework | Codeception (Craft's built-in) | Matches Craft CMS core, well-supported, has example suite in vendor |
| Target versions | Craft 5.x, PHP 8.2+, DDEV 1.23+ | Matches current Craft 5 requirements. Revisit when Craft 6 ships |
| License | TBD | Decide before open-sourcing. MIT is the likely choice for a scaffold |

---

## Patterns to Discover and Document

As we build the a11y checker plugin, watch for and document these items. Move them to a "Discovered Patterns" section (or the relevant docs) as they are resolved:

### Rough Edges
- Any DDEV config that needs manual adjustment
- Composer gotchas (version constraints, path resolution)
- Craft project config conflicts or merge issues
- Asset bundle development workflow (rebuilding, caching)

### Conventions Worth Standardizing
- Plugin directory structure beyond the scaffold
- How to add CP routes and controllers
- Asset bundle setup (JS/CSS bundling approach)
- How templates in `craft-install/templates/` relate to plugin testing

### Things That Need Generalizing
- Namespace and handle (currently hardcoded to `viget\ddev` and `ddev-plugin`)
- DDEV project name
- Composer package name and metadata
- Craft site name and URL
- Author information

---

## Future: Interactive Setup Script

Filed for later. When the template is ready for public use:

```bash
./setup.sh  # or `make init`
```

Would prompt for:
- Plugin name and handle
- Composer vendor/package name
- PHP namespace
- DDEV project name
- Author info

And rename all placeholder values throughout the repo.

---

## Future: Testing Setup

Craft CMS ships a Codeception test framework in its own `vendor/craftcms/cms/src/test/` directory with an example test suite. When we're ready to add tests to the starter:

- Copy structure from `vendor/craftcms/cms/src/test/internal/example-test-suite/`
- Configure `codeception.yml` at the plugin root
- Set up `tests/_craft/config/` with test-specific Craft config
- Use DDEV's database for test runs (or a separate test DB)
- The starter should include this out of the box

The Pest Craft CMS plugin is an alternative but still maturing. Codeception is the safer bet for now.

---

## Future: CI/CD Template

The starter should include a GitHub Actions workflow that runs out of the box:

- Lint PHP (PHP_CodeSniffer or PHP-CS-Fixer)
- Run Codeception tests against a DDEV-like environment (or a standalone MariaDB/MySQL service)
- Optionally run PHPStan for static analysis

This pairs with the testing setup — once tests exist, CI should run them automatically.

---

## Open Questions

_None remaining — all questions resolved during brainstorming._

## Resolved Questions

1. **Who is the audience?** Viget internal first, open source later.
2. **How should DB be set up?** Project config only — minimal, clean.
3. **How should users customize the template?** Document find/replace for now. Interactive script later.
4. **What testing framework?** Codeception, matching Craft CMS core.
5. **What license?** Decide when we open-source. MIT is the likely choice but no need to lock it in now.
6. **Should the starter include CI out of the box?** Decide later. Focus on the core scaffold first.
