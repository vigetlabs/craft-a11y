---
status: complete
priority: p3
issue_id: "014"
tags: [code-review, php, security, defense-in-depth]
dependencies: []
---

# Add explicit (int) casts on data attributes in Plugin.php

## Problem Statement

The HTML heredoc in `Plugin.php:65-66` interpolates `$entryId`, `$siteId`, and `$draftId` directly into HTML without explicit escaping. While these values are always integers from Craft's database layer (not user-supplied strings), adding explicit `(int)` casts demonstrates defense-in-depth and protects against future refactoring that might introduce string-typed values.

## Findings

- `src/Plugin.php:61-63` - Values used directly in heredoc HTML
- `getCanonicalId()` returns int, `siteId` returns int, `draftId` returns int|null
- Current risk: Negligible (all integer sources)

## Proposed Solutions

### Option 1: Add explicit int casts

**Approach:**
```php
$entryId = (int) $entry->getCanonicalId();
$siteId = (int) $entry->siteId;
$draftId = (int) ($entry->draftId ?: 0);
```

**Effort:** 5 minutes | **Risk:** Low

## Acceptance Criteria

- [ ] All interpolated values in HTML heredoc are explicitly cast

## Work Log

### 2026-02-16 - Initial Discovery

**By:** Claude Code (code review) - Security reviewer flagged as defense-in-depth recommendation.
