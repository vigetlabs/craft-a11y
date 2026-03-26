---
status: complete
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

### Option 1: Remove detail panel, keep count only (approved)

**Approach:** Remove the expandable `<details>` passes list, `passDetails` normalization, lazy toggle listener, and all `.viget-a11y-passes-*` CSS. Keep just the pass count in the slideout summary bar (line 243).

**Effort:** 20 minutes | **Risk:** Low

## Recommended Action

Remove the expandable passed-rules detail panel. Show just the pass count. Remove `passDetails` normalization, the `<details>` section (lines 302-330), lazy toggle listener, and `.viget-a11y-passes-*` CSS (lines 232-270).

## Acceptance Criteria

- [ ] Pass count still shows in slideout summary bar
- [ ] No expandable passes list in slideout
- [ ] `passDetails` normalization removed from JS
- [ ] `.viget-a11y-passes-*` CSS removed
- [ ] No dead code remaining

## Work Log

### 2026-02-16 - Initial Discovery

**By:** Claude Code (code review) - Simplicity reviewer recommended removing for V1.
