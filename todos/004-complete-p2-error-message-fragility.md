---
status: complete
priority: p2
issue_id: "004"
tags: [code-review, javascript, architecture, state-machine]
dependencies: []
---

# Fix error message ordering fragility in state machine

## Problem Statement

In the error handler at `a11y-checker.js:600-602`, the error message is set on the DOM directly *before* calling `setState(State.ERROR)`. This works only because the `ERROR` case in `updateSidebarUI()` (lines 132-135) happens not to clear `statusEl.textContent`. If anyone adds `statusEl.textContent = ''` to the ERROR case during future maintenance, all error messages silently vanish. The state machine should be the single source of truth for UI state.

## Findings

- `resources/js/a11y-checker.js:600-602` - Error message set on DOM, then setState called
- `resources/js/a11y-checker.js:132-135` - ERROR case in updateSidebarUI does not touch statusEl
- Implicit coupling: error message survives only because ERROR case omits a status clear
- All other states (IDLE, FETCHING_URL, LOADING_IFRAME, etc.) explicitly set statusEl content

## Proposed Solutions

### Option 1: Store error message in state, render in updateSidebarUI

**Approach:** Add a `lastErrorMessage` variable. Set it in the catch block, then have `updateSidebarUI`'s ERROR case render it.

```javascript
let lastErrorMessage = null;

// In catch block:
lastErrorMessage = message;
setState(State.ERROR);

// In updateSidebarUI ERROR case:
case State.ERROR:
  btn.disabled = false;
  btn.textContent = 'Try Again';
  statusEl.textContent = lastErrorMessage || 'An error occurred.';
  break;
```

**Pros:**
- State machine is single source of truth for all UI
- Explicit, not implicit
- Future-proof against ERROR case modifications

**Cons:**
- Adds one more module-level variable

**Effort:** 10 minutes

**Risk:** Low

## Recommended Action

_To be filled during triage._

## Technical Details

**Affected files:**
- `resources/js/a11y-checker.js:37-41` - module-level state variables
- `resources/js/a11y-checker.js:132-135` - ERROR case in updateSidebarUI
- `resources/js/a11y-checker.js:577-602` - error handling in catch block

## Resources

- **PR:** https://github.com/vigetlabs/craft-a11y/pull/1

## Acceptance Criteria

- [ ] Error messages display correctly for all error types (TIMEOUT, CROSS_ORIGIN, LOAD_FAILED, etc.)
- [ ] Error messages persist through re-renders
- [ ] ERROR case in updateSidebarUI explicitly renders the error message

## Work Log

### 2026-02-16 - Initial Discovery

**By:** Claude Code (code review)

**Actions:**
- Architecture review identified implicit DOM ordering dependency
- Verified all other states explicitly set statusEl content
- Proposed explicit state variable approach

**Learnings:**
- State machines should own all UI state, not rely on DOM mutation ordering
