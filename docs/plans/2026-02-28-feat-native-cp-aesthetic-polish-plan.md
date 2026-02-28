---
title: "feat: Native CP Aesthetic Polish"
type: feat
status: completed
date: 2026-02-28
---

# Native CP Aesthetic Polish

## Overview

Overhaul the A11y Checker plugin's visual design to look and feel like a built-in Craft CMS feature. Replace custom CSS patterns with Craft's native design tokens, component classes, and structural patterns. The result should be indistinguishable from a first-party Craft sidebar section.

## Problem Statement / Motivation

The current UI works but looks like a third-party addon. It uses hardcoded color values, custom component patterns, and a container structure that doesn't match how Craft renders its own sidebar sections. Specific issues:

- **No section heading** -- Craft sidebar sections use `<fieldset>` + `<legend class="h6">` (uppercase, 11px, gray). Our section has no heading at all.
- **Custom impact badges** -- We use custom `.viget-a11y-impact--*` classes with hardcoded Tailwind-ish colors. Craft has a native `.status-label` pill pattern.
- **Hardcoded spacing** -- Mix of raw px values (4, 6, 8, 10, 12, 14px) instead of Craft's spacing scale (`--xs`, `--s`, `--m`, `--l`, `--xl`).
- **No dark mode support** -- All fallback colors are light-mode only. Craft 5 has full dark mode via its CSS custom property system.
- **No loading spinner** -- Scans can take 30 seconds with only static "Checking..." text.
- **Inconsistent error treatment** -- Success gets a styled box; errors get bare text.
- **Color-only severity indicators** -- Impact badges rely on color alone (WCAG 1.4.1 violation -- ironic for an a11y checker).
- **Slideout re-check closes the panel** -- User loses context and must re-open.

## Proposed Solution

Three files change: `a11y-checker.css`, `a11y-checker.js`, and `Plugin.php`. No new files, no database changes, no PHP logic changes.

### Phase 1: Structural Alignment (PHP + CSS)

**`src/Plugin.php`** -- Update sidebar HTML to match Craft's native sidebar section pattern:

```php
// Before (current):
<div id="viget-a11y-container" ...>
  <div class="viget-a11y-sidebar">
    <button class="btn viget-a11y-check-btn">Check Accessibility</button>
    ...
  </div>
</div>

// After (native pattern):
<fieldset id="viget-a11y-container" ...>
  <legend class="h6">Accessibility</legend>
  <div class="viget-a11y-sidebar">
    <button class="btn viget-a11y-check-btn">Check Accessibility</button>
    ...
  </div>
</fieldset>
```

**`resources/css/a11y-checker.css`** -- Replace container styles:

```css
// Before:
#viget-a11y-container {
  margin-top: 14px;
  padding-top: 14px;
  border-top: 1px solid var(--gray-200, #e5e7eb);
}

// After:
#viget-a11y-container {
  margin-block-start: var(--m);
  padding-block-start: var(--m);
  border-block-start: 1px solid var(--border-hairline);
}
```

### Phase 2: Component Patterns (CSS + JS)

#### Impact Badges --> Status Labels

Replace custom badge HTML/CSS with Craft's `.status-label` pattern. Add text prefixes for non-color severity indication.

```javascript
// Before (JS):
el('span', { className: 'viget-a11y-impact viget-a11y-impact--critical' }, [`${count}`])

// After (JS):
el('span', { className: 'status-label red' }, [
  el('span', { className: 'status-label__icon', textContent: '!' }),
  `${count} Critical`
])
```

**Severity mapping to Craft status-label colors:**

| Impact    | Craft Color Class | Icon/Prefix |
|-----------|-------------------|-------------|
| Critical  | `.status-label.red`    | `!` or filled dot |
| Serious   | `.status-label.orange` | `!` or filled dot |
| Moderate  | `.status-label.yellow` | filled dot |
| Minor     | `.status-label.blue`   | filled dot |

#### Summary Box --> Craft Pane Pattern

```css
// Before:
.viget-a11y-summary--pass {
  background: var(--green-050, #ecfdf5);
  color: var(--green-600, #059669);
}

// After -- use Craft's semantic colors:
.viget-a11y-summary--pass {
  background: var(--bg-success);
  color: var(--fg-success);
  border: 1px solid var(--border-success);
  border-radius: var(--radius-md);
}

.viget-a11y-summary--fail {
  background: var(--bg-error);
  color: var(--fg-error);
  border: 1px solid var(--border-error);
  border-radius: var(--radius-md);
}
```

#### Error State --> Styled Container

Add a visual container for error messages matching success/failure summary weight:

```css
.viget-a11y-summary--error {
  background: var(--bg-error);
  color: var(--fg-error);
  border: 1px solid var(--border-error);
  border-radius: var(--radius-md);
  padding: var(--s);
  font-size: var(--font-size);
}
```

#### Loading Spinner

Add Craft's native `.spinner` during scanning states:

```javascript
// In updateSidebarUI(), FETCHING_URL through RUNNING_AXE states:
statusEl.replaceChildren(
  el('div', { className: 'flex' }, [
    el('div', { className: 'spinner spinner--sm' }),
    'Checking accessibility...'
  ])
);
```

#### Buttons

- **"Check Accessibility" / "Re-check"** -- Keep as `.btn` (default style, full width). This matches Craft's secondary action pattern.
- **"View Full Results"** -- Change to `.btn.small` for visual hierarchy beneath the summary.
- **"Re-check" in slideout** -- Use `.btn.small` or `.btn.secondary.small`.

### Phase 3: Design Token Migration (CSS)

Replace all hardcoded values with Craft CSS custom properties:

| Current | Craft Token |
|---------|-------------|
| `14px` margins/padding | `var(--m)` |
| `8px` gaps | `var(--s)` |
| `4px` small gaps | `var(--xs)` |
| `24px` slideout padding | `var(--xl)` |
| `border-radius: 4px` | `var(--radius-md)` |
| `border-radius: 3px` | `var(--radius-sm)` |
| `font-size: 12px` | Use `.smalltext` class or `font-size: 0.75rem` |
| `font-size: 13px` | `var(--font-size)` (14px base) |
| `font-size: 14px` | `var(--font-size)` |
| `font-size: 18px` | Match Craft `h1` (18px) |
| `color: var(--gray-600)` | `color: var(--light-text-color)` |
| `color: var(--gray-500)` | `color: var(--fg-subtle)` |
| `1px solid var(--gray-200, #e5e7eb)` | `1px solid var(--border-hairline)` |
| `background: var(--gray-050, #f9fafb)` | `background: var(--secondary-pane-bg)` |
| `background: var(--gray-100, #f3f4f6)` | `background: var(--gray-100)` |
| `outline: 2px solid var(--focus-ring, #2563eb)` | `box-shadow: var(--focus-ring)` |
| `font-family: var(--font-mono, ...)` | `font-family: SFMono-Regular, Consolas, Liberation Mono, Menlo, Courier, monospace` (match Craft's `.code`) |

### Phase 4: Slideout Improvements (JS + CSS)

#### In-place Re-check

Instead of destroying the slideout on re-check, show a loading state inside it:

```javascript
// In slideout re-check handler:
// 1. Disable the re-check button
// 2. Show spinner overlay on slideout content
// 3. Run scan
// 4. On complete, rebuild slideout content in place
// 5. Re-enable button
```

#### Slideout Structure

Use Craft-native classes inside the slideout content:

```javascript
// Title: <h2> (matches Craft h1 at 18px but use h2 for proper hierarchy)
// Summary: use .pane pattern (secondary pane inside slideout)
// Impact groups: keep <details>/<summary> but style with Craft tokens
// Rule cards: use .pane.hairline pattern for cards
// Code blocks: use <pre><code class="code"> pattern
```

#### Heading Hierarchy

```
<h2> "Accessibility Check Results"      (slideout title)
  <h3> "Violations"                     (section heading)
    <h4> "Critical (3)"                 (impact group, inside <summary>)
      <h5> "Images must have alt text"  (rule title)
```

### Phase 5: Accessibility of the Plugin UI Itself

- [x] Add `aria-haspopup="dialog"` to "View Full Results" button
- [x] Ensure impact badges have non-color severity indicators (text labels or icons alongside color)
- [x] Wrap code snippets in `<pre><code>` for proper AT announcement
- [x] Verify `role="status"` + `aria-live="polite"` works correctly with spinner content changes
- [x] Add `aria-busy="true"` to sidebar container during scanning

## Technical Considerations

**Dark mode:** By using Craft's semantic CSS custom properties (`--text-color`, `--bg-error`, `--border-hairline`, etc.), dark mode support comes automatically. Craft's tokens are defined for both light and dark themes. The only custom colors we may need are the impact badge colors, which map directly to Craft's `.status-label` color variants (already dark-mode-aware).

**No build step:** All changes are to plain CSS and vanilla JS files. No compilation or bundling needed.

**Backward compatibility:** This is a pure visual change. No PHP API changes, no database changes, no new dependencies. The HTML structure changes slightly (div -> fieldset, new classes) but all data attributes and IDs remain the same.

**Performance:** No performance impact. We're changing CSS values and a few DOM element tags/classes.

## Acceptance Criteria

### Functional Requirements

- [x] Plugin sidebar section has a "ACCESSIBILITY" heading matching Craft's `.h6` style
- [x] Impact badges use Craft's `.status-label` pattern with color + text (not color alone)
- [x] Summary boxes (pass/fail/error) all have consistent visual containers using Craft semantic colors
- [x] A Craft `.spinner` appears during all scanning states
- [x] "View Full Results" button uses `.btn.small` for visual hierarchy
- [x] Re-check from slideout updates in-place without closing the panel
- [x] All spacing uses Craft's spacing scale (`--xs`, `--s`, `--m`, `--l`, `--xl`)
- [x] All borders use `var(--border-hairline)` or semantic border tokens
- [x] All text colors use `var(--text-color)`, `var(--light-text-color)`, or `var(--fg-subtle)`
- [x] Code blocks use `<pre><code>` with Craft's monospace font stack
- [x] Focus states use `box-shadow: var(--focus-ring)` matching Craft's pattern
- [x] Dark mode renders correctly with no hardcoded light-mode colors remaining

### Non-Functional Requirements

- [x] No new CSS classes where a Craft native class exists
- [x] No hardcoded hex colors in CSS (all via custom properties)
- [x] No raw px values for spacing (all via spacing scale variables)

## Files Changed

| File | Changes |
|------|---------|
| `resources/css/a11y-checker.css` | Full rewrite: design tokens, Craft patterns, remove custom badge styles |
| `resources/js/a11y-checker.js` | Update DOM creation: status-label classes, spinner, pre/code blocks, slideout re-check, heading hierarchy, aria attributes |
| `src/Plugin.php` | Change sidebar HTML: `<div>` -> `<fieldset>`, add `<legend class="h6">Accessibility</legend>` |

## Dependencies & Risks

**Low risk.** All changes are cosmetic. Craft's CSS custom properties are stable and well-documented in their source. The `.status-label`, `.btn`, `.spinner`, `.code`, `.h6` classes are core CP classes unlikely to change.

**One consideration:** Craft's `.status-label` class applies `text-transform: uppercase` and `font-size: 0.6875rem` (11px). If we use this for impact badges, the count text will be smaller and uppercased. This is actually desirable -- it matches how Craft displays status info elsewhere.

## References & Research

### Internal References

- Craft CP CSS tokens: `craft-install/vendor/craftcms/cms/src/web/assets/cp/dist/css/cp.css`
- Craft CP theme overrides: `craft-install/vendor/craftcms/cms/src/web/assets/theme/dist/cp.css`
- Craft sidebar pattern: `craft-install/vendor/craftcms/cms/src/base/Element.php:6224-6253`
- Status label helper: `craft-install/vendor/craftcms/cms/src/helpers/Cp.php:985-1004`
- Slideout memory leak fix: `docs/solutions/ui-bugs/slideout-memory-leak-A11yCheckerPlugin-20260216.md`

### Craft CP Design Token Quick Reference

```
Spacing: --2xs (2px), --xs (4px), --s (8px), --m (14px), --l (18px), --xl (24px)
Radius:  --radius-sm (3px), --radius-md (4px), --radius-lg (5px)
Heights: --ui-control-height (34px), --ui-control-height-small (30px)
Colors:  --text-color, --light-text-color, --fg-subtle, --fg-error, --fg-success, --fg-warning
Borders: --border-hairline, --border-hairline-medium, --border-error, --border-success
Bg:      --pane-bg, --secondary-pane-bg, --bg-error, --bg-success, --bg-warning
Shadow:  --pane-shadow, --focus-ring
```
