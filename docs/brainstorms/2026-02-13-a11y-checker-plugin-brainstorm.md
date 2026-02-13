# Brainstorm: Craft CMS A11y Checker Plugin

**Date:** 2026-02-13
**Status:** Complete
**Related:** `docs/plans/craft-a11y-plugin-dev-initial-plan.md`

---

## What We're Building

A Craft CMS plugin that lets content editors check the accessibility of an entry from the control panel. When editing an entry that has a URL, editors click "Check Accessibility" to scan the live preview with axe-core and see WCAG 2.1 AA results in a slideout panel. A summary badge in the entry sidebar provides at-a-glance status.

### Core Flow

1. Editor opens an entry that has a preview URL
2. A11y check summary and button appear in the entry sidebar
3. Editor clicks "Check Accessibility"
4. Plugin loads the entry's preview URL in a hidden iframe
5. axe-core runs against the iframe content (WCAG 2.1 Level AA)
6. Summary stats update in the sidebar (pass/fail counts)
7. Full results display in a Craft slideout panel with violations, impact levels, affected elements, and fix guidance

---

## Why This Approach

### axe-core in the browser (client-side)

**Chosen over:** pa11y (Node CLI), WAVE API (external), HTML_CodeSniffer (less maintained)

- No server-side dependencies — runs entirely in the browser
- Industry standard with low false-positive rate
- WCAG 2.0/2.1/2.2 coverage
- Well-documented JS API, actively maintained by Deque
- Can be bundled directly into the plugin's CP asset bundle

### Manual trigger (button click)

**Chosen over:** auto-on-preview, auto-on-save

- Simplest to implement, no performance overhead
- Editor controls when the check runs
- Architecture should support adding auto-trigger later

### Same-domain assumption for iframe

**Chosen over:** PHP proxy, postMessage

- Simplifies V1 — no server-side HTML fetching or proxy layer
- Works in most Craft setups where CP and frontend share a domain
- Cross-origin support can be added later if real-world usage demands it

### axe-core bundling

**Chosen over:** CDN link, npm runtime dependency

- Vendor the `axe.min.js` file into the plugin's asset bundle so it ships self-contained
- No build toolchain or npm install required at plugin install time
- Version is pinned and updated manually when a new axe-core release warrants it
- File size is manageable (~300 KB minified) for a CP-only asset

### Slideout panel with sidebar summary

**Chosen over:** modal, inline-only, separate tab

- Slideout uses Craft's native `Craft.Slideout` pattern — feels built-in
- Sidebar summary provides at-a-glance awareness without opening the slideout
- Sidebar shows: violation count, pass count, last check timestamp
- Slideout shows: full violation details grouped by impact, affected elements with CSS selectors, axe-core fix guidance

---

## Key Decisions

| Decision | Choice | Rationale |
|---|---|---|
| A11y engine | axe-core (client-side JS) | Industry standard, no server deps, low false positives |
| Check trigger | Manual button click | Simple, no perf overhead. Auto-trigger designed for later |
| Cross-origin strategy | Same-domain assumption | Simplifies V1. Address CORS only if it becomes a real issue |
| Field-level traceability | None for V1 | Significant complexity. Document approach for future |
| Results UI | Sidebar summary + slideout panel | Native Craft UX patterns |
| axe-core delivery | Vendored `axe.min.js` in asset bundle | Self-contained, no CDN or npm dependency at install time |
| WCAG level | Hard-coded AA, no settings UI | Covers most compliance needs. Settings can come later |
| Scope | All entries with preview URLs | Zero config. Entries without URLs are automatically skipped |
| Plugin naming | `viget/craft-a11y-checker` | See naming details below |

### Plugin Naming

- **Composer package:** `viget/craft-a11y-checker`
- **PHP namespace:** `viget\a11ychecker`
- **Craft handle:** `viget-a11y-checker`
- **Display name:** "Viget A11y Checker"
- **Entry class:** `viget\a11ychecker\Plugin`
- **PSR-4 autoload:** `viget\a11ychecker\` maps to `src/`

The rename from these scaffold names (`viget/ddev-plugin`, `viget\ddev`) should happen as the first implementation step.

---

## What V1 Does NOT Include

- **No field-level traceability** — Violations show CSS selectors only, not which Craft field they belong to. Documented as a future enhancement using data attributes.
- **No settings UI** — Hard-coded WCAG 2.1 AA. No rule exclusions, no per-section configuration.
- **No persistence** — Results are ephemeral, shown in the current session only. No database storage.
- **No cross-origin support** — Assumes CP and frontend share a domain.
- **No automated testing** — Tests deferred until the plugin's architecture and core APIs settle (post-V1).
- **No site-wide auditing/crawling** — Single-entry checks only. Crawling is a separate future initiative.

---

## Future Exploration (Not V1)

### Near-term (post-V1, low complexity)
- WCAG level settings (A, AA, AAA selection)
- Rule exclusion configuration
- Auto-trigger on live preview open
- Cross-origin proxy fallback (server-side HTML fetch when iframe is blocked)

### Medium-term (moderate complexity)
- Field-level traceability via Twig helpers and data attributes
- Click-to-edit from violation to the specific Craft field
- Rich-text field checking (scan CKEditor/Redactor content before full-page rendering)
- Content fingerprinting as a fallback traceability method

### Long-term (high complexity, may require separate plugins or services)
- Persistent results database with migration
- Dashboard widget for site-wide a11y status
- Scheduled background crawling/checks (requires queue jobs)
- CI/CD integration (headless axe-core runs via CLI or API)
- PDF/CSV export
- Before/after comparison (depends on persistent results)

---

## Open Questions

_None remaining — all questions resolved during brainstorming._

## Resolved Questions

1. **Should the button appear for all entry types or be configurable?** All entries with preview URLs. Zero config.
2. **What happens for entries without a URL?** Button doesn't appear. Automatic detection.
3. **Should editors dismiss/acknowledge issues?** Not in V1. Ephemeral results only.
4. **Opt-in vs opt-out tracing?** Deferred — no traceability in V1.
5. **Performance overhead for auto-injection?** Deferred — no auto-injection in V1.
