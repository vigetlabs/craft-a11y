---
status: complete
priority: p3
issue_id: "007"
tags: [code-review, javascript, simplification]
dependencies: []
---

# Simplify or remove cancellation token pattern

## Problem Statement

The `createCancelToken()` factory (lines 44-53) and 6+ `throwIfCancelled()` calls throughout `startScan()` add ceremony for a scenario the state machine already prevents. The `ACTIONABLE_STATES` guard on line 421 makes concurrent scans structurally impossible — the button is disabled during scanning.

## Findings

- `resources/js/a11y-checker.js:44-53` - Cancel token factory (~10 lines)
- 6 `throwIfCancelled()` calls sprinkled through startScan()
- `resources/js/a11y-checker.js:421` - ACTIONABLE_STATES guard already prevents concurrent scans
- Button is disabled during scan (line 120-121)

## Proposed Solutions

### Option 1: Remove entirely

**Approach:** Remove `createCancelToken()` and all `throwIfCancelled()` calls. The state machine guard is sufficient.

**Effort:** 15 minutes | **Risk:** Low

### Option 2: Keep as defensive safety net

**Approach:** The cancel token handles edge cases like Craft autosave replacing sidebar DOM mid-scan. Keep it for robustness.

**Effort:** 0 | **Risk:** Low

## Recommended Action

Remove `createCancelToken()` factory function and all `throwIfCancelled()` calls. The `ACTIONABLE_STATES` guard on line 421 is sufficient to prevent concurrent scans. Remove `currentToken` variable and all references.

## Acceptance Criteria

- [ ] `createCancelToken()` function removed
- [ ] All `throwIfCancelled()` calls removed
- [ ] `currentToken` variable removed
- [ ] `token.cancelled` check in catch block removed or replaced with simple guard
- [ ] Scans complete correctly without concurrent scan issues
- [ ] No stale results displayed after re-check

## Work Log

### 2026-02-16 - Initial Discovery

**By:** Claude Code (code review) - Simplicity reviewer flagged as overbuilt.
