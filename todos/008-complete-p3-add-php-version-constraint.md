---
status: complete
priority: p3
issue_id: "008"
tags: [code-review, composer, packaging]
dependencies: []
---

# Add PHP ^8.2 version constraint to composer.json

## Problem Statement

The `composer.json` requires `craftcms/cms: ^5.3.0` but does not specify a PHP version. Craft 5 requires PHP 8.2+. Without an explicit constraint, users on PHP 8.1 get a confusing Craft dependency error instead of a clear PHP version mismatch.

## Findings

- `composer.json:7-9` - Only requires `craftcms/cms`, no `php` constraint
- Craft 5 requires PHP 8.2+

## Proposed Solutions

### Option 1: Add php constraint

**Approach:** Add `"php": "^8.2"` to the require block.

**Effort:** 2 minutes | **Risk:** Low

## Acceptance Criteria

- [ ] `composer.json` includes `"php": "^8.2"` in require

## Work Log

### 2026-02-16 - Initial Discovery

**By:** Claude Code (code review) - Architecture reviewer flagged.
