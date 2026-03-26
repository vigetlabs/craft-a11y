---
status: complete
priority: p3
issue_id: "010"
tags: [code-review, javascript, consistency]
dependencies: []
---

# Fix DOM re-query helpers inconsistency

## Problem Statement

The code has four DOM re-query helper functions (`getContainer`, `getBtn`, `getStatusEl`, `getResultsEl`) that re-query from `document.getElementById` every call. However, the initial `container` reference on line 30 is captured once at init and used directly on line 611 without re-querying. This is inconsistent — if Craft replaces sidebar DOM, the line 611 reference goes stale.

## Findings

- `resources/js/a11y-checker.js:30` - `const container = document.getElementById('viget-a11y-container')` captured once
- `resources/js/a11y-checker.js:56-73` - Four re-query helpers that always go through getElementById
- `resources/js/a11y-checker.js:611` - Uses initial `container` reference directly
- The re-query pattern exists for Craft autosave DOM replacement, but it's applied inconsistently

## Proposed Solutions

### Option 1: Use re-query helpers consistently

**Approach:** Replace line 611 `container.querySelector` with `getBtn()`.

**Effort:** 5 minutes | **Risk:** Low

### Option 2: Drop re-query helpers, use cached references

**Approach:** If Craft doesn't replace EVENT_DEFINE_SIDEBAR_HTML content during autosave, the re-query is unnecessary. Cache all references at init.

**Effort:** 15 minutes | **Risk:** Low (needs verification)

## Acceptance Criteria

- [ ] DOM element access is consistent throughout the file

## Work Log

### 2026-02-16 - Initial Discovery

**By:** Claude Code (code review) - Simplicity and performance reviewers both flagged.
