---
status: pending
priority: p3
issue_id: "012"
tags: [code-review, javascript, performance, ux]
dependencies: []
---

# Consider reducing 1-second settle delay

## Problem Statement

After iframe load, the code unconditionally waits 1 second (`AXE_SETTLE_DELAY_MS = 1000`) for the page to "settle" before injecting axe-core. This adds a fixed 1-second cost to every scan, even for simple pages that are fully rendered at load time.

## Findings

- `resources/js/a11y-checker.js:17` - `const AXE_SETTLE_DELAY_MS = 1000`
- `resources/js/a11y-checker.js:488-490` - Unconditional setTimeout

## Proposed Solutions

### Option 1: Reduce to 500ms

**Approach:** Change `AXE_SETTLE_DELAY_MS` to 500. Most pages settle well within this.

**Effort:** 2 minutes | **Risk:** Low

### Option 2: Use MutationObserver for intelligent settling

**Approach:** Watch for DOM mutations and resolve when no changes for 300ms.

**Effort:** 1 hour | **Risk:** Medium

## Acceptance Criteria

- [ ] Scan completes successfully on pages with async content
- [ ] Perceived scan speed improves

## Work Log

### 2026-02-16 - Initial Discovery

**By:** Claude Code (code review) - Performance reviewer flagged fixed 1s cost.
