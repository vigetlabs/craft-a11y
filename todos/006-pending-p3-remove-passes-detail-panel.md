---
status: pending
priority: p3
issue_id: "006"
tags: [code-review, javascript, css, simplification]
dependencies: ["003"]
---

# Consider removing expandable passed-rules detail panel

## Problem Statement

The expandable "Passed Rules" list in the slideout (28 lines JS, 6 lines normalization, 38 lines CSS) adds complexity for a feature most users will never open. The pass count alone in the summary bar provides the useful metric. Individual pass names are not actionable for content editors.

## Findings

- `resources/js/a11y-checker.js:302-330` - Passes detail section with lazy toggle rendering
- `resources/js/a11y-checker.js:559-564` - passDetails normalization
- `resources/css/a11y-checker.css:232-270` - 38 lines of passes-specific CSS
- ~72 total LOC could be removed
- Depends on resolution of issue 003 (resultTypes config)

## Proposed Solutions

### Option 1: Remove detail panel, keep count only

**Approach:** Keep the pass count in the summary bar (line 243). Remove the expandable list, `passDetails` normalization, and related CSS.

**Effort:** 20 minutes | **Risk:** Low

### Option 2: Keep as-is for completeness

**Approach:** Leave the passes detail UI for users who want to verify which rules passed.

**Effort:** 0 | **Risk:** Low

## Acceptance Criteria

- [ ] Pass count still shows in slideout summary
- [ ] No dead CSS/JS if panel removed

## Work Log

### 2026-02-16 - Initial Discovery

**By:** Claude Code (code review) - Simplicity reviewer recommended removing for V1.
