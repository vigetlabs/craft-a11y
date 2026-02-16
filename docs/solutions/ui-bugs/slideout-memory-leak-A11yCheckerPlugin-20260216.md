---
module: A11y Checker Plugin
date: 2026-02-16
problem_type: ui_bug
component: frontend_stimulus
symptoms:
  - "Repeated re-checks leak Slideout DOM nodes and event listeners"
  - "Browser memory usage grows with each accessibility scan cycle"
root_cause: memory_leak
resolution_type: code_fix
severity: medium
tags: [craft-cms, slideout, memory-leak, garnish, dom-cleanup]
---

# Troubleshooting: Craft.Slideout Memory Leak on Repeated Destroy/Recreate Cycles

## Problem

When using `Craft.Slideout` in a Craft CMS control panel plugin and destroying/recreating it across multiple user interactions, calling `.close()` and setting the reference to `null` is not sufficient cleanup. The Slideout's DOM containers (`$outerContainer`, `$shade`) and internal event listeners persist in memory, accumulating with each cycle.

## Environment

- Module: A11y Checker Plugin (Craft CMS 5.x CP plugin)
- Craft CMS Version: 5.3+
- Affected Component: JavaScript Slideout management in `resources/js/a11y-checker.js`
- Date: 2026-02-16

## Symptoms

- Each "Re-check" scan creates a new Slideout instance after destroying the previous one
- After multiple re-checks in a single session, orphaned Slideout DOM containers remain in the page
- Event listeners (shade click, escape key handlers) accumulate with each cycle
- Browser DevTools Elements panel shows growing number of detached Slideout containers

## What Didn't Work

**Attempted Solution 1:** `slideoutInstance.close()` followed by `slideoutInstance = null`
- **Why it failed:** `close()` only hides the Slideout panel. Per `Slideout.js:179-206`, it removes CSS classes, hides the shade, adds a `hidden` class to `$outerContainer`, and manages UI layers -- but it does **not** remove DOM elements or detach event listeners. Setting the JS reference to `null` orphans everything.

## Solution

Call `destroy()` which is a built-in method on `Craft.Slideout` (inherited from `Garnish.Base`).

**Code changes:**

```javascript
// Before (broken):
function destroySlideout() {
    if (slideoutInstance) {
      slideoutInstance.close();
      slideoutInstance = null;
    }
}

// After (fixed):
function destroySlideout() {
    if (slideoutInstance) {
      slideoutInstance.close();
      slideoutInstance.destroy();
      slideoutInstance = null;
    }
}
```

## Why This Works

### Source: `Craft.Slideout.destroy()` (Slideout.js:207-221)

```javascript
destroy: function () {
  if (this.$shade) {
    this.$shade.remove();      // Removes shade DOM element
    this.$shade = null;
  }
  this.$outerContainer.remove(); // Removes outer container (parent of $container)
  this.$outerContainer = null;
  this.$container = null;
  Craft.Slideout.instances = Craft.filterObject(
    Craft.Slideout.instances,
    (instance) => instance !== this
  );
  this.base();                   // Calls Garnish.Base.destroy()
}
```

### Source: `Garnish.Base.destroy()` (Garnish.js)

```javascript
destroy: function() {
    this.trigger('destroy');
    this.removeAllListeners(this._listeners); // Removes all namespaced event listeners
}
```

### What `destroy()` handles that `close()` does not:

| Cleanup step | `close()` | `destroy()` |
|---|---|---|
| Hide panel visually | Yes | N/A |
| Remove `$shade` from DOM | No | Yes |
| Remove `$outerContainer` from DOM | No | Yes (removes `$container` too since it's a child) |
| Null all jQuery references | No | Yes |
| Remove from `Craft.Slideout.instances` registry | No | Yes |
| Detach all namespaced event listeners | No | Yes (via `Garnish.Base.destroy`) |
| Trigger 'destroy' event for other cleanup | No | Yes |

**No defensive checks needed.** `destroy()` is defined directly on `Craft.Slideout` (not just inherited), so `typeof destroy === 'function'` guards are unnecessary. It also handles its own `$container.remove()` via `$outerContainer.remove()`, so manual `$container.remove()` is redundant.

## Prevention

- **`close()` = hide temporarily, `destroy()` = remove permanently.** This pattern applies to all Garnish UI components: `Craft.Slideout`, `Craft.Modal`, `Craft.HUD`, etc.
- If reusing a Slideout across interactions, prefer updating its content in-place rather than destroying and recreating
- Test repeated interaction cycles in browser DevTools to verify no DOM accumulation
- When in doubt, check the component's source in `vendor/craftcms/cms/src/web/assets/cp/src/js/` for its cleanup API

## Related Issues

No related issues documented yet.
