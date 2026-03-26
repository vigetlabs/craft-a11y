---
status: complete
priority: p2
issue_id: "001"
tags: [code-review, packaging, composer]
dependencies: []
---

# Add craft-install/, docs/, CLAUDE.md to archive.exclude

## Problem Statement

The `composer.json` `archive.exclude` list does not include `craft-install/`, `docs/`, or `CLAUDE.md`. When this plugin is published via Packagist and users install it via Composer, the archive will include the entire `craft-install/` directory (a full Craft CMS installation), internal documentation, and AI-specific config files. This significantly bloats the package and exposes internal development artifacts.

## Findings

- `composer.json:21-35` lists exclusions but omits `craft-install`, `docs`, `CLAUDE.md`, `README.md` screenshots directory
- `craft-install/` contains a complete Craft CMS app with its own `composer.lock` (2431 lines), config, templates
- `docs/` contains internal planning documents not relevant to plugin consumers
- `CLAUDE.md` contains AI-specific instructions and credentials (login info for dev environment)

## Proposed Solutions

### Option 1: Add missing directories to archive.exclude

**Approach:** Add `craft-install`, `docs`, `CLAUDE.md` to the existing exclude list.

**Pros:**
- Simple one-line fix
- Standard Composer packaging practice

**Cons:**
- None

**Effort:** 5 minutes

**Risk:** Low

## Recommended Action

_To be filled during triage._

## Technical Details

**Affected files:**
- `composer.json:21-35` - archive.exclude array

## Resources

- **PR:** https://github.com/vigetlabs/craft-a11y/pull/1
- **Composer archive docs:** https://getcomposer.org/doc/04-schema.md#archive

## Acceptance Criteria

- [ ] `craft-install/` excluded from archive
- [ ] `docs/` excluded from archive
- [ ] `CLAUDE.md` excluded from archive
- [ ] Verify with `composer archive --format=zip` that excluded dirs are not present

## Work Log

### 2026-02-16 - Initial Discovery

**By:** Claude Code (code review)

**Actions:**
- Architecture review identified missing exclusions
- Verified craft-install/ contains full Craft CMS app (~2400 lines of composer.lock alone)

**Learnings:**
- Craft CMS plugin scaffolds with embedded test installs need careful archive exclusion
