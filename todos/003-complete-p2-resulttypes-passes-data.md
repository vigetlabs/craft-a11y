---
status: complete
priority: p2
issue_id: "003"
tags: [code-review, javascript, axe-core, correctness]
dependencies: []
---

# Fix resultTypes config or remove passes detail UI

## Problem Statement

The axe-core `resultTypes: ['violations']` option on line 533 tells axe to only return full node data for violations. The `passes` array may be empty or contain minimal results, making the "Passed Rules" section in the slideout potentially misleading (showing "0 rules passed" when rules actually passed). The code at lines 559-564 normalizes `results.passes` but the data may not be what's expected.

## Findings

- `resources/js/a11y-checker.js:530-533` - `resultTypes: ['violations']` in axe.run() config
- `resources/js/a11y-checker.js:559-564` - `passDetails` normalization from `results.passes`
- `resources/js/a11y-checker.js:302-330` - Expandable "Passed Rules" section in slideout
- `resources/js/a11y-checker.js:178-184` - Pass count shown in sidebar summary
- axe-core docs: `resultTypes` controls which result groups get full node data, but `passes` array should still be populated with rule-level info (just no nodes). Needs verification.

## Proposed Solutions

### Option 1: Add 'passes' to resultTypes

**Approach:** Change to `resultTypes: ['violations', 'passes']` to ensure passes data is fully populated.

**Pros:**
- Passes section works correctly with full data
- Simple config change

**Cons:**
- Slightly more data returned from axe-core (more memory, slightly slower)

**Effort:** 5 minutes

**Risk:** Low

### Option 2: Remove passes detail UI entirely (recommended by simplicity reviewer)

**Approach:** Keep only the pass count in the summary bar. Remove the expandable "Passed Rules" list, `passDetails` normalization, and related CSS (~72 LOC saved).

**Pros:**
- Simpler code, fewer lines
- Pass count is the useful metric; individual pass names are not actionable
- Eliminates the data accuracy question entirely

**Cons:**
- Less detail for users who want to see which rules passed

**Effort:** 20 minutes

**Risk:** Low

### Option 3: Verify current behavior, document it

**Approach:** Test with axe-core v4.11.1 to confirm what `results.passes` contains with `resultTypes: ['violations']`. If it returns rule-level data (id, description) without nodes, the current code works correctly.

**Pros:**
- No code change needed if it works
- Evidence-based decision

**Cons:**
- Takes time to verify
- Behavior may change across axe-core versions

**Effort:** 30 minutes

**Risk:** Low

## Recommended Action

Follow the simplicity reviewer's recommendation: **Remove the expandable passes detail panel entirely.** Keep just the pass count in the summary bar. This eliminates the data accuracy question, saves ~72 LOC (JS + CSS), and removes the `passDetails` normalization. The pass count alone is the useful metric — individual pass rule names are not actionable for content editors.

## Technical Details

**Affected files:**
- `resources/js/a11y-checker.js:530-533` - axe.run() config
- `resources/js/a11y-checker.js:559-570` - result normalization
- `resources/js/a11y-checker.js:302-330` - passes UI (if removing)
- `resources/css/a11y-checker.css:232-270` - passes CSS (if removing)

## Resources

- **PR:** https://github.com/vigetlabs/craft-a11y/pull/1
- **axe-core resultTypes docs:** https://www.deque.com/axe/core-documentation/api-documentation/#options-parameter

## Acceptance Criteria

- [ ] Passes count accurately reflects axe-core scan results
- [ ] If passes detail UI remains, it shows correct rule data
- [ ] No misleading "0 rules passed" when rules actually passed

## Work Log

### 2026-02-16 - Initial Discovery

**By:** Claude Code (code review)

**Actions:**
- Architecture and simplicity reviewers both flagged this
- Identified potential data accuracy issue with resultTypes config
- Proposed three approaches with different tradeoffs

**Learnings:**
- axe-core resultTypes controls node-level detail, not whether result groups are populated
