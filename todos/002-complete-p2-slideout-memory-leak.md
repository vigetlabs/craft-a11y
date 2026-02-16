---
status: complete
priority: p2
issue_id: "002"
tags: [code-review, performance, javascript, memory-leak]
dependencies: []
---

# Fix Slideout memory leak on repeated scans

## Problem Statement

When `destroySlideout()` is called during re-checks, it calls `slideoutInstance.close()` and sets the reference to `null`. However, `Craft.Slideout` attaches event listeners to the DOM (shade click, escape key) and creates DOM elements. Simply calling `.close()` and nulling the reference does not remove those DOM elements or event listeners. Each re-check creates a new Slideout instance, causing orphaned DOM nodes and listeners to accumulate.

## Findings

- `resources/js/a11y-checker.js:221-226` - `destroySlideout()` only calls `.close()` then nulls
- `resources/js/a11y-checker.js:197-219` - `openSlideout()` creates new instances
- `resources/js/a11y-checker.js:429` - `destroySlideout()` called at start of every scan
- Craft's Garnish UI components typically have a `destroy()` method
- Repeated re-checks in a single session will accumulate leaked DOM and listeners

## Proposed Solutions

### Option 1: Call destroy() and remove container

**Approach:** Use Craft.Slideout's proper cleanup API.

```javascript
function destroySlideout() {
    if (slideoutInstance) {
      slideoutInstance.close();
      if (slideoutInstance.$container) {
        slideoutInstance.$container.remove();
      }
      if (typeof slideoutInstance.destroy === 'function') {
        slideoutInstance.destroy();
      }
      slideoutInstance = null;
    }
}
```

**Pros:**
- Properly cleans up DOM and event listeners
- Follows Craft/Garnish conventions

**Cons:**
- Need to verify Craft.Slideout API has destroy()

**Effort:** 15 minutes

**Risk:** Low

### Option 2: Rebuild slideout content in-place instead of destroying

**Approach:** Instead of destroying and recreating, replace the slideout's inner content on re-check.

**Pros:**
- No destroy/create cycle
- Single slideout instance for the page lifetime

**Cons:**
- More complex content replacement logic
- May not work well with Craft.Slideout's internal state

**Effort:** 1 hour

**Risk:** Medium

## Recommended Action

_To be filled during triage._

## Technical Details

**Affected files:**
- `resources/js/a11y-checker.js:221-226` - destroySlideout function
- `resources/js/a11y-checker.js:197-219` - openSlideout function

## Resources

- **PR:** https://github.com/vigetlabs/craft-a11y/pull/1
- **Craft Slideout docs:** https://craftcms.com/docs/5.x/reference/cp/slideouts.html

## Acceptance Criteria

- [ ] No orphaned DOM nodes after repeated re-checks
- [ ] No accumulated event listeners after repeated re-checks
- [ ] Slideout opens correctly after re-check completes
- [ ] Focus returns to trigger button on close

## Work Log

### 2026-02-16 - Initial Discovery

**By:** Claude Code (code review)

**Actions:**
- Performance review identified memory leak pattern
- Verified destroySlideout() only calls close(), not destroy()
- Confirmed Garnish components typically have destroy() method

**Learnings:**
- Craft.Slideout inherits from Garnish base classes which manage DOM cleanup via destroy()
