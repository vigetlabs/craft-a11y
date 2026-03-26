---
title: "feat: Build Craft A11y Checker Plugin V1"
type: feat
status: completed
date: 2026-02-16
deepened: 2026-02-16
related:
  - docs/brainstorms/2026-02-13-a11y-checker-plugin-brainstorm.md
  - docs/plans/craft-a11y-plugin-dev-initial-plan.md
---

# Build Craft A11y Checker Plugin V1

## Enhancement Summary

**Deepened on:** 2026-02-16
**Research agents used:** security-sentinel, performance-oracle, architecture-strategist, code-simplicity-reviewer, julik-frontend-races-reviewer, best-practices-researcher (iframe sandboxing), best-practices-researcher (axe-core API), framework-docs-researcher (Craft CMS 5.x), Context7 (axe-core docs, Craft CMS docs)

### Key Improvements from Research

1. **Corrected axe.min.js size**: 561KB minified (not 300KB) -- lazy loading is even more important
2. **Fixed security model**: `requireAcceptsJson()` is NOT a security control; need `requireCpRequest()` + `requirePostRequest()`; honest documentation of sandbox limitations
3. **Added state machine design**: Prevents race conditions from double-clicks, concurrent scans, and async overlap
4. **Added cancellation token pattern**: Single mechanism to coordinate timeout, load, and scan lifecycle
5. **Optimized axe-core injection**: Use inline `script.textContent` instead of `script.src` to eliminate an async step
6. **Simplified architecture**: Removed premature PreviewService abstraction, collapsed 5 phases to 3 + pre-work, dropped "Needs Review" UI section
7. **Added Craft-specific API details**: `Craft.sendActionRequest()`, `Craft.Slideout` base class usage, `DefineHtmlEvent` patterns, preview token generation
8. **Added pre-flight fetch**: Detect iframe load failures (X-Frame-Options, HTTP errors) before loading

---

## Overview

Build a Craft CMS 5.x plugin that lets content editors check the accessibility of any entry with a URL directly from the control panel. The editor clicks "Check Accessibility" in the entry sidebar, the plugin loads the entry's preview in a hidden iframe, runs axe-core (WCAG 2.1 AA), and displays results in a Craft slideout panel with a summary badge in the sidebar.

This is a V1 focused on the core check-and-display loop. No persistence, no settings UI, no cross-origin support, no field-level traceability.

## Problem Statement

Content editors in Craft CMS have no built-in way to check whether their content meets accessibility standards. They must leave the CMS, use external tools, and mentally map CSS selectors back to their fields. This creates friction that means accessibility checks happen rarely or not at all.

## Proposed Solution

A self-contained Craft plugin that:

1. Adds a "Check Accessibility" button to the entry sidebar for any entry with a preview URL
2. Loads the entry's preview in a hidden sandboxed iframe
3. Injects and runs axe-core against the iframe content
4. Displays a pass/violation summary in the sidebar
5. Shows full results in a Craft slideout panel grouped by impact level

## Technical Approach

### Architecture

```
src/
  Plugin.php                     # Main plugin class: events, URL rules, init
  controllers/
    CheckController.php          # Returns preview URL + token, inline logic (no service layer)
  assets/
    A11yCheckerAsset.php         # CP asset bundle (registers JS/CSS, depends on CpAsset)
resources/
  js/
    a11y-checker.js              # Main UI: sidebar, iframe, axe-core, slideout
    vendor/
      axe.min.js                 # Vendored axe-core v4.11.x (~561KB minified, lazy-loaded)
  css/
    a11y-checker.css             # Slideout and sidebar result styles
```

> **Why no PreviewService?** The preview URL + token logic has a single caller (`CheckController`). Extracting it into a service is premature abstraction. If a second consumer appears (e.g., scheduled crawling), extract then.

### Key Technical Decisions

| Decision              | Choice                                                                                              | Rationale                                                                                                                              |
| --------------------- | --------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| axe-core delivery     | Vendored `axe.min.js` v4.11.x, lazy-loaded as inline script on button click                         | Self-contained; no 561KB overhead on every entry edit page. Inline injection (`script.textContent`) eliminates async script load step. |
| Preview URL           | Primary preview target URL + Craft preview token (usage-limited, short-expiry)                      | Handles drafts, disabled entries, and pending entries correctly via Craft's token system                                               |
| iframe containment    | `sandbox="allow-scripts allow-same-origin"` with `allow-top-navigation` omitted                     | Prevents accidental frame-busting navigation. Note: NOT a security boundary for hostile same-origin content (documented below).        |
| Results rendering     | All axe output HTML-entity-escaped via `textContent`. Never use `innerHTML` with axe data.          | Prevents XSS from frontend content executing in CP context                                                                             |
| Cross-origin handling | Catch `DOMException` on `iframe.contentDocument` access; show error message                         | Handles both upfront cross-domain and runtime cross-origin redirects. No proactive detection infrastructure needed.                    |
| axe-core timing       | 1s delay after iframe load event; consider MutationObserver settle for future                       | Pragmatic default. Imperfect for heavy SPAs -- documented limitation.                                                                  |
| iframe lifecycle      | Navigate to `about:blank`, null references, then remove from DOM. Always via `finally` block.       | Ensures cleanup on success, error, and timeout paths. Prevents memory leaks.                                                           |
| Async coordination    | State machine + cancellation token per scan cycle                                                   | Prevents race conditions from double-clicks, timeout/load overlap, and DOM mutations                                                   |
| axe-core execution    | `resultTypes: ['violations']` for performance. Include passes count but not full pass node details. | Major performance win -- only computes full node details for violations                                                                |
| JS from CP            | `Craft.sendActionRequest()` for AJAX calls                                                          | Automatically handles CSRF tokens and `Accept: application/json` header                                                                |

### Craft Integration Points

| Hook/Event                                | Purpose                                     | Details                                                                                                                                                                           |
| ----------------------------------------- | ------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Entry::EVENT_DEFINE_SIDEBAR_HTML`        | Inject sidebar button + summary             | Register on `Entry::class` specifically. `$event->sender` is the Entry. Append to `$event->html`. Register asset bundle here.                                                     |
| `UrlManager::EVENT_REGISTER_CP_URL_RULES` | Register `CheckController` routes           | Format: `'viget-a11y-checker/check/preview-url' => 'viget-a11y-checker/check/preview-url'`                                                                                        |
| `A11yCheckerAsset` (asset bundle)         | Load `a11y-checker.js` + `a11y-checker.css` | Must depend on `CpAsset::class` to ensure Craft CP JS (Garnish, `Craft.Slideout`, etc.) loads first. Use `View::registerJsVar()` to pass vendored axe.min.js published URL to JS. |

### Asset Bundle Implementation Details

```php
// A11yCheckerAsset.php
$this->sourcePath = __DIR__ . '/../../resources';  // or use Yii alias
$this->depends = [CpAsset::class];
$this->js = ['js/a11y-checker.js'];
$this->css = ['css/a11y-checker.css'];
// Note: axe.min.js is NOT in this array -- it is lazy-loaded
```

To pass the published URL of axe.min.js to JavaScript:

```php
// In the EVENT_DEFINE_SIDEBAR_HTML handler, after registering the bundle:
$assetUrl = Craft::$app->getAssetManager()->getPublishedUrl(
    '@viget/a11ychecker/../resources', true
);
Craft::$app->getView()->registerJsVar('vigetA11yAxeUrl', $assetUrl . '/js/vendor/axe.min.js');
```

### Sidebar UI States

| State                                             | Display                                                                                                                                                                                     |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Idle** (no check run, or after results cleared) | "Check Accessibility" button only                                                                                                                                                           |
| **Checking**                                      | Spinner + "Checking..." text, button disabled. ARIA live region announces "Checking accessibility..."                                                                                       |
| **Complete** (scan finished)                      | If violations > 0: violation count by impact + pass count + "View Full Results" link. If violations === 0: green checkmark + "No violations found" + pass count + "View Full Results" link. |
| **Error**                                         | Error message describing the failure. "Try Again" button.                                                                                                                                   |

> **Simplification from original plan:** Merged "Success" and "Results" into a single "Complete" state -- the zero-violations case is just a conditional within the same state.

### State Machine (Core Async Design)

The checker must be modeled as a state machine from the start to prevent race conditions:

```
IDLE ──[click]──> FETCHING_URL ──[got url]──> LOADING_IFRAME
  ^                    |                           |
  |                    |[error]                    |[load event]
  |                    v                           v
  |                  ERROR              INJECTING_AXE ──[injected]──> RUNNING_AXE
  |                    |                    |                             |
  |                    |                    |[error]                      |[results]
  |                    v                    v                             v
  +──[retry]──── ERROR <────────────── ERROR                        COMPLETE
  |                                                                     |
  +──[re-check]─────────────────────────────────────────────────────────+
```

**Rules:**

- Button click is ignored in any state other than `IDLE`, `COMPLETE`, or `ERROR`
- Each scan creates a **cancellation token**. When a new scan starts, the old token is cancelled. All async callbacks (timeout, load, axe.run resolve) check the token before proceeding.
- Timeout handler cancels the load listener. Load handler cancels the timeout.
- Before processing axe.run() results, verify iframe is still connected (`iframe.isConnected`).
- Before any sidebar DOM update, re-acquire the container element via `document.querySelector('#viget-a11y-container')` to handle Craft's autosave DOM replacement.

### Cancellation Token Pattern

```javascript
// ~12 lines, no dependencies. Create one per scan cycle.
function createCancelToken() {
  let cancelled = false;
  return {
    get cancelled() {
      return cancelled;
    },
    cancel() {
      cancelled = true;
    },
    throwIfCancelled() {
      if (cancelled) throw new Error("Cancelled");
    },
  };
}
```

### Slideout Panel Structure

Results displayed in `Craft.Slideout` (base class, not CpScreenSlideout) with a jQuery content element:

```javascript
const $content = $('<div class="a11y-results">...</div>');
const slideout = new Craft.Slideout($content, {
  autoOpen: true,
  closeOnEsc: true,
  closeOnShadeClick: true,
  triggerElement: $checkButton[0], // Return focus on close
});
```

Slideout content structure:

```
Accessibility Check Results
├── Summary bar: X violations, Y passes
├── Violations (grouped by impact)
│   ├── Critical (expanded by default)
│   │   └── Rule: image-alt
│   │       ├── Description + how-to-fix guidance (from axe help + helpUrl)
│   │       └── Affected elements (first 10 per rule, escaped HTML + CSS selectors)
│   ├── Serious
│   ├── Moderate
│   └── Minor
└── Passes (collapsed by default, rendered lazily on expand)
```

> **Simplification from original plan:** Dropped "Needs Review" (axe-core `incomplete`) section. These require accessibility expertise to interpret and would confuse content editors. If needed post-V1, add as a separate section.

> **Performance:** Violation details rendered lazily -- section headers and counts shown eagerly; individual violations rendered when a section is expanded. Cap at 10 affected elements per rule with "and N more" indicator.

### Security Measures

1. **XSS prevention**: All axe-core result fields (`node.html`, `node.target`, `node.failureSummary`, `any[].message`, etc.) are treated as untrusted. Use `element.textContent = value` for all text. Never use `innerHTML`, `outerHTML`, `insertAdjacentHTML`, or jQuery `.html()` with axe data. Validate `helpUrl` starts with `https://` before rendering as a link.

2. **CSRF + Request validation**: `CheckController` enforces:

   ```php
   $this->requireCpRequest();      // Only from CP (defense-in-depth)
   $this->requirePostRequest();    // POST only (triggers Craft's CSRF validation)
   $this->requireAcceptsJson();    // Content negotiation (NOT a security control)
   ```

3. **Authorization**: Controller verifies the current user can view the specific entry:

   ```php
   $entry = Entry::findOne($entryId);
   if (!$entry || !$entry->canView(Craft::$app->getUser()->getIdentity())) {
       throw new ForbiddenHttpException('...');
   }
   ```

4. **Preview token hardening**: Create tokens with usage limit and short expiry:

   ```php
   $token = Craft::$app->getTokens()->createPreviewToken($route, usageLimit: 2);
   // Usage limit: 1 for the load + 1 buffer for redirects
   // Expiry: uses config previewTokenDuration (typically 24h), acceptable for V1
   ```

5. **iframe sandbox (with honest limitations)**: `sandbox="allow-scripts allow-same-origin"` with `allow-top-navigation` omitted.
   - **What it prevents:** Accidental `top.location` navigation (frame-busting scripts) that would navigate the editor away from the CP.
   - **What it does NOT prevent:** The W3C spec warns that combining `allow-scripts` + `allow-same-origin` allows the sandboxed page to remove its own sandbox. For same-origin content, the sandbox is NOT a security boundary against hostile scripts. This is acceptable because the iframe loads the site's own frontend. The real risk is third-party scripts embedded in the frontend; those are trusted by the site owner as part of their frontend stack.
   - **Additional protection:** The iframe has a short lifetime (created, scanned, destroyed in seconds). Combined with the `finally`-block cleanup, the attack window is minimal.

### Preview URL Generation (in CheckController)

```php
// 1. Get entry and verify access (see Security above)
// 2. Get primary preview target
$previewTargets = $entry->getPreviewTargets();
if (empty($previewTargets)) {
    return $this->asFailure('Entry has no preview URL');
}
$url = $previewTargets[0]['url'];

// 3. Generate preview token
$token = Craft::$app->getTokens()->createPreviewToken(
    ['preview/preview', [
        'elementType' => Entry::class,
        'canonicalId' => $entry->getCanonicalId(),
        'siteId' => $entry->siteId,
        'draftId' => $entry->draftId,
        'revisionId' => null,
        'userId' => Craft::$app->getUser()->getId(),
    ]],
    usageLimit: 2
);

// 4. Build tokenized URL
$previewUrl = UrlHelper::urlWithParams($url, [
    Craft::$app->getConfig()->getGeneral()->tokenParam => $token,
]);

// 5. Return with forward-compatible shape
return $this->asJson([
    'mode' => 'iframe',  // Future: 'proxy' for cross-origin
    'url' => $previewUrl,
    'siteId' => $entry->siteId,
]);
```

### axe-core Injection Strategy

**Use inline script injection** (`script.textContent`) instead of a `script.src` load. This eliminates an entire async step (script network fetch + load event in the iframe):

```javascript
// 1. Fetch axe.min.js text once, cache in parent scope
if (!cachedAxeSource) {
  const response = await fetch(vigetA11yAxeUrl);
  cachedAxeSource = await response.text();
}

// 2. Inject as inline script into iframe
const script = iframe.contentDocument.createElement("script");
script.textContent = cachedAxeSource;
iframe.contentDocument.head.appendChild(script);

// 3. Verify injection succeeded
if (!iframe.contentWindow.axe) {
  throw new Error("axe-core injection failed");
}

// 4. Run scan
const results = await iframe.contentWindow.axe.run(iframe.contentDocument, {
  runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"],
  resultTypes: ["violations"], // Performance: only full details for violations
});
```

> **Why inline injection?** A `script.src` load creates another async step that needs its own load/error handler and timeout. With inline injection, the script executes synchronously when appended. The 561KB source is fetched once via `fetch()` and cached in a parent-scope variable for re-checks.

### iframe Lifecycle and Cleanup

```javascript
// Always clean up, even on error:
function cleanupIframe(iframe) {
  if (!iframe) return;
  // 1. Navigate to about:blank to unload page context
  iframe.src = "about:blank";
  // 2. Remove all event listeners (use stored references)
  iframe.removeEventListener("load", onLoad);
  iframe.removeEventListener("error", onError);
  // 3. Remove from DOM
  if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
  // 4. Null references
  iframe = null;
}

// Usage: always in finally block
try {
  // ... iframe load, axe-core scan ...
} catch (err) {
  // ... handle error ...
} finally {
  cleanupIframe(iframe);
}
```

### Pre-flight Fetch (Optional Enhancement)

Before loading the iframe, make a HEAD request to detect failures early:

```javascript
const response = await fetch(previewUrl, {
  method: "HEAD",
  credentials: "same-origin",
});
if (!response.ok) {
  throw new Error(`Preview page returned ${response.status}`);
}
const xfo = response.headers.get("X-Frame-Options");
if (xfo && xfo.toUpperCase() === "DENY") {
  throw new Error("Preview page blocks iframe embedding");
}
```

> This is a best-effort check. Not all servers return accurate headers for HEAD requests, and CSP `frame-ancestors` is harder to parse. The try/catch on `iframe.contentDocument` access remains the definitive safety net.

## Implementation Phases

### Pre-work: Scaffold Rename

Rename the scaffold from `viget/ddev-plugin` to `viget/craft-a11y-checker`. This is setup, not a feature phase.

**Tasks:**

- [x] Rename PHP namespace: `viget\ddev` -> `viget\a11ychecker` in `src/Plugin.php`
- [x] Update root `composer.json`: package name (`viget/craft-a11y-checker`), PSR-4 autoload (`viget\\a11ychecker\\` -> `src/`), `extra.handle` (`viget-a11y-checker`), `extra.class` (`viget\a11ychecker\Plugin`), `extra.name` (`Viget A11y Checker`)
- [x] Update `craft-install/composer.json`: require `viget/craft-a11y-checker` instead of `viget/ddev-plugin`
- [x] Update `craft-install/config/project/project.yaml`: plugin handle to `viget-a11y-checker`
- [x] Remove `Craft::dd('Hello World')` from `Plugin.php`
- [x] Run `ddev composer install --dir craft-install` to re-symlink
- [x] Run `ddev craft project-config/apply` to verify plugin loads
- [x] Create directory structure: `src/controllers/`, `src/assets/`, `resources/js/vendor/`, `resources/css/`

**Success criteria:** `ddev craft` runs without error. Settings > Plugins shows "Viget A11y Checker".

**Verification (browser):**

1. Open `https://craft-viget-a11y.ddev.site/admin` -- log in with admin/password
2. Navigate to `https://craft-viget-a11y.ddev.site/admin/settings/plugins` -- confirm "Viget A11y Checker" appears and is enabled
3. Navigate to `https://craft-viget-a11y.ddev.site/admin/entries/entries/9-invalid-and-enabled` -- confirm the "View" link now points to `https://craft-viget-a11y.ddev.site/entries/invalid-and-enabled` (same domain as CP, not `ddev-craft-plugin.ddev.site`)

---

### Phase 1: Button + Preview URL Controller

Add the "Check Accessibility" button to entry sidebars and build the controller that returns tokenized preview URLs. Bake in accessibility from the start (use a real `<button>`, ARIA live region).

**Tasks:**

- [x] Create `src/assets/A11yCheckerAsset.php`:
  - `$sourcePath` pointing to `resources/` directory
  - `$depends = [CpAsset::class]`
  - `$js = ['js/a11y-checker.js']`, `$css = ['css/a11y-checker.css']`
  - axe.min.js NOT in `$js` array (lazy-loaded)
- [x] In `Plugin.php`, register `EVENT_DEFINE_SIDEBAR_HTML` handler on `Entry::class`:
  - `$event->sender` gives the Entry instance
  - Skip if `$entry->getPreviewTargets()` returns empty
  - Skip if `$entry->getIsRevision()` returns true
  - Register `A11yCheckerAsset` bundle
  - Pass vendored axe.min.js published URL to JS via `View::registerJsVar()`
  - Pass entry ID and site ID to JS via `data-` attributes on sidebar HTML
  - Append sidebar HTML to `$event->html`: a `<div id="viget-a11y-container">` with a real `<button>`, an ARIA live region (`role="status"`, `aria-live="polite"`), and a results container
- [x] Register CP URL rules in `Plugin.php` `init()`:
  ```php
  Event::on(UrlManager::class, UrlManager::EVENT_REGISTER_CP_URL_RULES, function($event) {
      $event->rules['viget-a11y-checker/check/<action>'] = 'viget-a11y-checker/check/<action>';
  });
  ```
- [x] Create `src/controllers/CheckController.php`:
  - `actionPreviewUrl()`: accepts entryId + siteId via POST
  - Security: `requireCpRequest()`, `requirePostRequest()`, `requireAcceptsJson()`
  - Authorization: `$entry->canView(Craft::$app->getUser()->getIdentity())`
  - Preview URL: get `getPreviewTargets()[0]['url']`, generate token via `Craft::$app->getTokens()->createPreviewToken()` with `usageLimit: 2`
  - Response: `{ mode: 'iframe', url: '...', siteId: N }`
- [x] Create stub `resources/js/a11y-checker.js`:
  - Initialize on DOM ready: find `#viget-a11y-container`, attach button click handler
  - On click: call `Craft.sendActionRequest('POST', 'viget-a11y-checker/check/preview-url', { data: { entryId, siteId } })` to get preview URL
  - Log result to console (iframe loading comes in Phase 2)
- [x] Create stub `resources/css/a11y-checker.css` with basic sidebar styling

**Files:**

```
src/Plugin.php                         # Event handlers, URL rules, init
src/controllers/CheckController.php    # NEW: preview URL endpoint
src/assets/A11yCheckerAsset.php        # NEW: asset bundle
resources/js/a11y-checker.js           # NEW: button click -> fetch preview URL
resources/css/a11y-checker.css         # NEW: basic styles
```

**Success criteria:**

- Button appears in sidebar for entries with URLs (is a real `<button>` element)
- Button does NOT appear for entries without URLs, non-Entry elements, or revisions
- Clicking button successfully retrieves the tokenized preview URL from the controller
- ARIA live region exists in the sidebar HTML

**Verification (browser):**

1. Open `https://craft-viget-a11y.ddev.site/admin/entries/entries/9-invalid-and-enabled` -- confirm "Check Accessibility" button appears in the right sidebar below the Metadata section
2. Open `https://craft-viget-a11y.ddev.site/admin/entries/entries/2-enabled-and-valid` -- confirm button also appears here
3. Open `https://craft-viget-a11y.ddev.site/admin/entries/entries/4-disabled-and-valid` -- confirm button appears (disabled entries still have preview targets)
4. Open `https://craft-viget-a11y.ddev.site/admin/entries/entries/8-draft-and-valid?draftId=4` -- confirm button appears (drafts have preview targets)
5. Click "Check Accessibility" on entry ID 9 -- open browser console, confirm the controller response logs with a `url` field containing `craft-viget-a11y.ddev.site` and a `token` parameter

---

### Phase 2: iframe Scan + Results Display

Load the preview in a hidden iframe, inject axe-core, collect results, update sidebar summary, and display results in a Craft slideout. This is the core of the plugin. Build the state machine, cancellation token, slideout, and keyboard/screen reader support together -- not as separate phases.

**Tasks:**

- [x] Download `axe.min.js` v4.11.x (latest stable from npm or jsDelivr) and place in `resources/js/vendor/`. Add a comment at the top with version number and download source for supply chain verification.
- [x] Implement the state machine in `a11y-checker.js`:
  - States: `IDLE`, `FETCHING_URL`, `LOADING_IFRAME`, `INJECTING_AXE`, `RUNNING_AXE`, `COMPLETE`, `ERROR`
  - Guard button clicks: ignore if not in `IDLE`, `COMPLETE`, or `ERROR`
  - Create a cancellation token per scan cycle
- [x] Implement the iframe flow:
  - Create hidden iframe: `sandbox="allow-scripts allow-same-origin"`, `style="position:absolute;width:0;height:0;border:0;overflow:hidden"`
  - Set `src` to the preview URL from Phase 1
  - Timeout: 30 seconds. Cancel on load event. Load event cancels timeout.
  - After load + 1s delay: verify iframe is still connected and `contentDocument` is accessible (try/catch DOMException for cross-origin). If DOMException, transition to ERROR with cross-domain message.
  - Inject axe-core via `script.textContent` (fetch source once, cache in variable)
  - Run `iframe.contentWindow.axe.run(iframe.contentDocument, { runOnly: [...], resultTypes: ['violations'] })`
  - Collect and normalize results (strip to display-relevant fields only: `id`, `impact`, `description`, `help`, `helpUrl`, and per node: `html` truncated to 500 chars, `target`, `failureSummary`)
  - Transition to COMPLETE. Store normalized results in a JS variable.
  - Clean up iframe in `finally` block (navigate to `about:blank`, remove listeners, remove from DOM, null references)
- [x] Implement sidebar summary update:
  - Re-acquire container via `document.querySelector('#viget-a11y-container')` before every DOM write (handles Craft autosave DOM replacement)
  - COMPLETE state: show violation count (with impact breakdown if > 0), pass count, "View Full Results" link
  - Zero violations: green indicator + "No violations found" + pass count
  - ARIA live region announces: "Check complete: X violations found"
- [x] Implement slideout panel using `Craft.Slideout`:
  - Pass `triggerElement` option pointing to the button (focus returns on close)
  - Build content as jQuery element with:
    - Summary bar: total violations and passes
    - Violations grouped by impact (critical > serious > moderate > minor)
    - Section headers rendered eagerly; violation details rendered lazily on expand
    - Each rule shows: description, impact level (text label, not color-only), affected elements (escaped, max 10 per rule with "and N more"), helpUrl link
    - Passes section collapsed by default, rendered lazily on expand
  - HTML-escape ALL axe-core output via `textContent`. Validate `helpUrl` starts with `https://` before rendering as link.
  - "View Full Results" link re-opens slideout from stored results variable (no re-scan)
  - "Re-check" button transitions to `IDLE` then triggers a new scan
- [x] Build `resources/css/a11y-checker.css`:
  - Impact level styling with text labels AND color (not color-only)
  - Code block styling for HTML snippets (monospace, light background)
  - Collapsible section expand/collapse
  - Focus-visible styles for interactive elements
- [x] Keyboard accessibility (built in, not bolted on):
  - Button: native `<button>` element (focusable by default, Enter/Space activates)
  - Slideout: `closeOnEsc: true`. Tab-navigable results. Heading hierarchy (`h2` for slideout title, `h3` for impact groups, `h4` for rules).
  - Focus management: Craft.Slideout handles focus trapping. `triggerElement` returns focus on close.
- [x] Error handling:
  - Timeout: "The page took too long to load. Check that the entry's URL is accessible and try again."
  - Cross-origin (`DOMException`): "Accessibility checking is not available for this site because its frontend is on a different domain than the control panel."
  - Load failure: "Could not load the entry's preview. The page may have an error."
  - axe-core error: "An error occurred during the accessibility check. Please try again."
  - All errors transition to ERROR state with "Try Again" button

**Files:**

```
resources/js/a11y-checker.js           # State machine, iframe, axe-core, sidebar, slideout
resources/js/vendor/axe.min.js         # NEW: vendored axe-core v4.11.x
resources/css/a11y-checker.css         # Result styles, focus styles
```

**Success criteria:**

- Clicking "Check Accessibility" runs the full scan and displays results
- Sidebar updates with violation/pass counts
- Slideout opens with grouped, readable, escaped results
- Zero-violation state shows clear success message
- Double-clicking the button does not create concurrent scans
- iframe is cleaned up on success AND error AND timeout
- Cross-origin iframe access failure caught and shows clear error
- 30s timeout fires and shows error if page doesn't load
- Screen readers announce check progress and results
- Keyboard users can trigger check, navigate results, close slideout
- Impact levels distinguishable without color alone

**Verification (browser):**

1. Open `https://craft-viget-a11y.ddev.site/admin/entries/entries/9-invalid-and-enabled` -- click "Check Accessibility":
   - Confirm spinner/loading state appears while checking
   - Confirm sidebar updates with violation count (expect 2+ violations: `heading-order`, `image-alt`)
   - Confirm slideout opens with violations grouped by impact
   - Confirm the `<img src="https://placehold.co/600x400">` snippet is shown as escaped text (not rendered as an image)
   - Close slideout, click "View Full Results" -- confirm slideout re-opens from cached data without re-scanning
2. Open `https://craft-viget-a11y.ddev.site/admin/entries/entries/2-enabled-and-valid` -- click "Check Accessibility":
   - Confirm zero-violation success state (green indicator + "No violations found")
3. Open `https://craft-viget-a11y.ddev.site/admin/entries/entries/4-disabled-and-valid` -- click "Check Accessibility":
   - Confirm the scan works for a disabled entry (preview token allows access)
   - Confirm no cross-origin or 404 error
4. Open `https://craft-viget-a11y.ddev.site/admin/entries/entries/8-draft-and-valid?draftId=4` -- click "Check Accessibility":
   - Confirm the scan works for a draft entry (preview token allows access)
5. On entry ID 9, rapidly double-click the button -- confirm only one scan runs (no concurrent scans, no errors)
6. Tab to the "Check Accessibility" button using keyboard -- confirm it is focusable and activates with Enter/Space

---

### Phase 3: Polish + Edge Cases

Verify the plugin works across entry types, fix edge cases discovered during Phase 2, and do a final pass.

**Tasks:**

- [x] Verify plugin works with:
  - Published entries (public URL)
  - Draft entries -- provisional and explicitly saved (via preview token)
  - Disabled entries (via preview token)
  - Single entries, channel entries, structure entries
  - Entries with multiple preview targets (uses first/primary)
  - Multi-site same-domain entries (uses current site context)
- [x] Handle edge case: entry loses preview URL after page render (e.g., URL format removed). Check `getPreviewTargets()` result in controller, return error if empty.
- [x] Handle edge case: Craft autosave replaces sidebar DOM while scan is running. The re-acquire-container pattern from Phase 2 handles this, but test it explicitly.
- [ ] Verify the plugin's own UI passes an axe-core scan (manually run axe DevTools extension against the entry edit page with the a11y checker visible)
- [ ] Test with a JS-heavy frontend page (Alpine.js or similar) to verify the 1s delay is adequate. Document as known limitation if results are incomplete for heavy SPAs.
- [x] Final CSS polish: consistent spacing, Craft CP visual integration, dark mode if Craft supports it

**Files:**

```
resources/js/a11y-checker.js    # Edge case handling, minor fixes
resources/css/a11y-checker.css  # Polish, dark mode
```

**Success criteria:**

- All entry types and states work correctly
- No JavaScript errors in console during normal use
- Plugin's own UI is accessible
- Edge cases handled gracefully

**Verification (browser):**

1. Open `https://craft-viget-a11y.ddev.site/admin/entries/entries/9-invalid-and-enabled` -- run a full check, then edit the Title field and wait for autosave. Confirm the sidebar a11y section is not broken by the autosave DOM replacement.
2. Run checks on all 4 test entries in sequence (IDs: 9, 2, 4, 8) -- confirm no console errors across any entry state
3. On entry ID 9 after running a check, click "Re-check" -- confirm fresh results appear (not stale)
4. Inspect the plugin's sidebar UI with browser DevTools accessibility tree -- confirm proper ARIA roles, button semantics, and heading hierarchy

## Acceptance Criteria

### Functional Requirements

- [x] "Check Accessibility" button appears in the sidebar of all entry types that have preview URLs
- [x] Button does NOT appear for entries without URLs, non-entry elements (assets, categories), or revisions
- [x] Clicking the button loads the entry's preview in a hidden iframe and runs axe-core (WCAG 2.1 AA)
- [x] Sidebar displays violation count, pass count, and a link to view full results
- [x] Full results display in a Craft slideout panel with violations grouped by impact level
- [x] Each violation shows: rule description, impact level (text, not color-only), affected elements (escaped HTML + CSS selectors), and fix guidance
- [x] Results can be re-viewed by clicking "View Full Results" without re-scanning
- [x] "Re-check" triggers a fresh scan
- [x] Cross-origin iframe access shows an informative error message
- [x] Draft and disabled entries can be checked (via preview token)

### Non-Functional Requirements

- [x] axe.min.js (~561KB) is lazy-loaded only when the check button is clicked
- [x] axe-core source cached after first fetch; re-checks don't re-download
- [x] iframe is cleaned up (about:blank, remove listeners, remove from DOM) on ALL exit paths
- [x] 30-second timeout for iframe loading
- [x] All axe-core result data is escaped via `textContent` before rendering (XSS prevention)
- [x] Controller requires `requireCpRequest()` + `requirePostRequest()` + entry-level `canView()` authorization
- [x] Plugin's own UI is keyboard-accessible and screen-reader-friendly
- [x] Impact levels are distinguishable without color alone (text labels + color)
- [x] Double-clicking does not create concurrent scans (state machine guards)

## Dependencies & Prerequisites

- **Craft CMS 5.3+** (for `EVENT_DEFINE_SIDEBAR_HTML` and preview target APIs)
- **axe-core 4.11.x** (vendored, ~561KB minified, no npm runtime dependency)
- **Same-domain assumption**: CP and frontend must share the same domain for V1
- Working DDEV environment with the plugin loaded via path repository

## Dev Environment & Test Data

### URLs

| Resource                      | URL                                                        |
| ----------------------------- | ---------------------------------------------------------- |
| **CP Admin**                  | `https://craft-viget-a11y.ddev.site/admin`                 |
| **CP Login**                  | `https://craft-viget-a11y.ddev.site/admin/login`           |
| **Entries List**              | `https://craft-viget-a11y.ddev.site/admin/entries/entries` |
| **Frontend** (after .env fix) | `https://craft-viget-a11y.ddev.site/`                      |

**Credentials:** admin / password

### Dev Environment Fix Required

> **Cross-domain mismatch:** The `PRIMARY_SITE_URL` in `craft-install/.env` is set to `https://ddev-craft-plugin.ddev.site/` (the old DDEV project name), but the CP runs on `https://craft-viget-a11y.ddev.site/`. This means entry frontend URLs (used in preview targets and "View" links) are on a different domain than the CP, which would trigger the plugin's cross-origin error on every check.
>
> **Fix in Pre-work phase:** Update `craft-install/.env` to set `PRIMARY_SITE_URL=https://craft-viget-a11y.ddev.site/`

### Test Entries

The Craft installation has 4 entries in the "Entries" channel section with different states and content, designed for testing:

| Entry                           | Status   | Admin Edit URL                                                                         | Expected A11y Violations                                          |
| ------------------------------- | -------- | -------------------------------------------------------------------------------------- | ----------------------------------------------------------------- |
| **Invalid and Enabled** (ID: 9) | Live     | `https://craft-viget-a11y.ddev.site/admin/entries/entries/9-invalid-and-enabled`       | `heading-order` (H2 skipped to H3), `image-alt` (img without alt) |
| **Enabled And Valid** (ID: 2)   | Live     | `https://craft-viget-a11y.ddev.site/admin/entries/entries/2-enabled-and-valid`         | Expected: 0 violations (clean content)                            |
| **Disabled And Valid** (ID: 4)  | Disabled | `https://craft-viget-a11y.ddev.site/admin/entries/entries/4-disabled-and-valid`        | Requires preview token to load; tests disabled entry flow         |
| **Draft And Valid** (ID: 8)     | Draft    | `https://craft-viget-a11y.ddev.site/admin/entries/entries/8-draft-and-valid?draftId=4` | Requires preview token to load; tests draft entry flow            |

### Entry Sidebar Structure

The entry edit screen has a right sidebar (accessible via "Skip to right sidebar" link) containing: Slug, Post Date, Expiry Date, and a Metadata section (Status toggle, Notes, ID, timestamps). The plugin's "Check Accessibility" button and results will be appended below this existing sidebar content via `EVENT_DEFINE_SIDEBAR_HTML`.

## Risk Analysis & Mitigation

| Risk                                                              | Mitigation                                                                                                          |
| ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| axe-core results contain attacker-controlled HTML                 | Escape ALL result fields via `textContent`. Never `innerHTML`.                                                      |
| iframe sandbox escape (allow-scripts + allow-same-origin)         | Accept as non-security-boundary. Short iframe lifetime + `finally` cleanup minimizes exposure. Documented honestly. |
| Frontend X-Frame-Options: DENY or frame-busting                   | Timeout catches unloaded iframes. Optional pre-flight HEAD request detects X-Frame-Options upfront.                 |
| JS-heavy frontends render after load event                        | 1s delay is pragmatic default. Documented as limitation for heavy SPAs.                                             |
| Race conditions (double-click, timeout vs. load, DOM replacement) | State machine + cancellation token + re-acquire container pattern.                                                  |

## What V1 Does NOT Include

- **No field-level traceability** -- violations show CSS selectors only
- **No settings UI** -- WCAG 2.1 AA is hard-coded
- **No persistence** -- results are ephemeral, session-only
- **No cross-origin support** -- same-domain assumption; cross-domain shows error
- **No automated testing** -- tests deferred until post-V1
- **No site-wide auditing** -- single-entry checks only
- **No "Needs Review" UI** -- axe-core `incomplete` results not shown (too noisy for editors)
- **No PreviewService** -- preview URL logic inline in controller (extract when a second consumer exists)

## Future Considerations

Documented for post-V1. These do NOT influence V1 architecture.

- WCAG level settings (A, AA, AAA) -- change `runOnly` config
- Auto-trigger on live preview open -- invoke same scan function from preview event
- Cross-origin proxy fallback -- extend controller response to `{ mode: 'proxy', html: '...' }`
- Field-level traceability via Twig helpers and data attributes
- Persistent results database (new service + migration)
- "Needs Review" section in slideout for `incomplete` results
- Dashboard widget for site-wide status
- MutationObserver DOM-settle heuristic instead of fixed 1s delay

## References & Research

### Internal References

- Brainstorm: `docs/brainstorms/2026-02-13-a11y-checker-plugin-brainstorm.md`
- Initial dev plan: `docs/plans/craft-a11y-plugin-dev-initial-plan.md`
- Current plugin entry point: `src/Plugin.php`

### Craft CMS API References

- `Entry::EVENT_DEFINE_SIDEBAR_HTML` -- `craft\events\DefineHtmlEvent`, register on `Entry::class`
- `Craft.sendActionRequest(method, action, options)` -- CP AJAX with auto CSRF
- `Craft.Slideout(contents, settings)` -- base slideout with jQuery content
- `Craft::$app->getTokens()->createPreviewToken($route, $usageLimit)` -- preview token service
- SEOmatic sidebar injection pattern: [SeoEntry.php](https://github.com/nystudio107/craft-seomatic/blob/develop-v5/src/seoelements/SeoEntry.php)

### axe-core API References

- WCAG 2.1 AA tags: `['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']` (additive, not hierarchical)
- `resultTypes: ['violations']` -- only full node details for violations (major performance win)
- `axe.run()` returns a Promise; always wrap in try/catch
- Results shape: `{ violations: [{ id, impact, description, help, helpUrl, nodes: [{ html, target, failureSummary }] }] }`
- axe-core v4.11.x: ~561KB minified, ~150KB gzipped
- Color-contrast rule is the primary bottleneck on large pages

### External References

- [axe-core GitHub](https://github.com/dequelabs/axe-core)
- [axe-core API Documentation](https://github.com/dequelabs/axe-core/blob/develop/doc/API.md)
- [axe-core Context Documentation](https://github.com/dequelabs/axe-core/blob/develop/doc/context.md)
- [Craft CMS 5.x Plugin Development](https://craftcms.com/docs/5.x/extend/)
- [Craft Asset Bundles](https://craftcms.com/docs/5.x/extend/asset-bundles.html)
- [Craft Controllers](https://craftcms.com/docs/5.x/extend/controllers.html)
- [WCAG 2.1 Guidelines](https://www.w3.org/TR/WCAG21/)
- [iframe sandbox W3C spec warning](https://html.spec.whatwg.org/multipage/iframe-embed-object.html#attr-iframe-sandbox)
- [Detached window memory leaks](https://web.dev/articles/detached-window-memory-leaks)

### Plugin Naming Reference

| Aspect           | Value                          |
| ---------------- | ------------------------------ |
| Composer package | `viget/craft-a11y-checker`     |
| PHP namespace    | `viget\a11ychecker`            |
| Craft handle     | `viget-a11y-checker`           |
| Display name     | Viget A11y Checker             |
| Entry class      | `viget\a11ychecker\Plugin`     |
| PSR-4 autoload   | `viget\a11ychecker\` -> `src/` |
