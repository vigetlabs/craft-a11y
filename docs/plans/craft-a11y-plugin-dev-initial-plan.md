# Craft CMS Accessibility Checker Plugin - Development Plan

## Overview

A Craft CMS plugin that allows content editors to check the accessibility of an
entry directly from the control panel. The plugin fetches the live preview HTML
and runs it through an accessibility checker, displaying pass/fail status with
detailed issue breakdowns.

---

## Phase 1: Research & Library Selection

### A11y Checker Library Options

| Library              | Type         | WCAG Support               | Pros                                                                                 | Cons                                          |
| -------------------- | ------------ | -------------------------- | ------------------------------------------------------------------------------------ | --------------------------------------------- |
| **axe-core**         | JS (browser) | 2.0, 2.1, 2.2 (A, AA, AAA) | Industry standard, excellent docs, actively maintained by Deque, low false positives | Runs client-side only                         |
| **HTML_CodeSniffer** | JS (browser) | 2.0, 2.1 (A, AA, AAA)      | Lightweight, customizable                                                            | Less active maintenance                       |
| **pa11y**            | Node CLI     | 2.0, 2.1 (via axe/htmlcs)  | Can run server-side, headless browser                                                | Requires Node process, heavier infrastructure |
| **WAVE API**         | External API | 2.0, 2.1                   | No infrastructure needed                                                             | Paid service, external dependency             |

### Recommended Approach: axe-core (Client-Side)

**Rationale:**

- Runs entirely in the browser - no server-side Node dependencies
- Industry standard with excellent WCAG 2.1/2.2 coverage
- Low false-positive rate
- Well-documented JavaScript API
- Can be bundled directly into the plugin's CP assets

---

## Phase 2: Technical Architecture

### High-Level Flow

```
┌─────────────────────────────────────────────────────────────┐
│                    Craft Control Panel                       │
│  ┌─────────────────────────────────────────────────────┐    │
│  │              Entry Edit Screen                       │    │
│  │  ┌─────────────────────────────────────────────┐    │    │
│  │  │  [Check Accessibility] button               │    │    │
│  │  └─────────────────────────────────────────────┘    │    │
│  └─────────────────────────────────────────────────────┘    │
└─────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────┐
│  1. Get preview URL for current entry                        │
│  2. Load preview in hidden iframe                            │
│  3. Run axe-core against iframe content                      │
│  4. Display results in slideout panel                        │
└─────────────────────────────────────────────────────────────┘
```

### Component Breakdown

#### 1. Plugin Structure (PHP)

```
craft-a11y-checker/
├── src/
│   ├── A11yChecker.php              # Main plugin class
│   ├── controllers/
│   │   └── CheckController.php      # AJAX endpoint for preview URL
│   ├── services/
│   │   └── PreviewService.php       # Generate preview URLs
│   └── assets/
│       └── A11yCheckerAsset.php     # CP asset bundle
├── resources/
│   ├── js/
│   │   ├── a11y-checker.js          # Main UI logic
│   │   └── vendor/
│   │       └── axe.min.js           # axe-core library
│   └── css/
│       └── a11y-checker.css         # Results styling
└── composer.json
```

#### 2. Entry Edit Integration

- Hook into entry edit page via
  `craft\web\View::EVENT_REGISTER_CP_TEMPLATE_ROOTS` or similar
- Add button to entry editor sidebar or header using
  `craft\events\DefineHtmlEvent`
- Alternatively: Create a custom field type that renders the check button

#### 3. Preview URL Generation

- Use Craft's built-in preview system (`entry.getPreviewUrl()`)
- Controller endpoint returns preview URL for the current entry via AJAX
- Handle draft vs. saved entry states

#### 4. Iframe-Based Checking

- Create hidden iframe in CP
- Load preview URL into iframe
- Wait for load, then inject/run axe-core
- Note: Same-origin policy considerations - preview must be accessible from CP
  domain

#### 5. Results UI

- Slideout panel or modal (use Craft's `Craft.Slideout` pattern)
- Summary: Pass/Fail indicator with issue counts
- Grouped by: Violations, Incomplete (needs review), Passes
- Each issue shows:
  - Rule ID and description
  - Impact level (critical, serious, moderate, minor)
  - Affected elements with CSS selectors
  - How to fix guidance (from axe-core)

---

## Phase 3: Implementation Tasks

### Sprint 1: Foundation

- [ ] Scaffold plugin using Craft generator
- [ ] Set up asset bundle with axe-core
- [ ] Create controller for preview URL endpoint
- [ ] Add button to entry edit page

### Sprint 2: Core Checking Logic

- [ ] Implement iframe loading mechanism
- [ ] Integrate axe-core scanning
- [ ] Handle cross-origin/preview token issues
- [ ] Build results data structure

### Sprint 3: UI & UX

- [ ] Design results slideout panel
- [ ] Implement pass/fail summary display
- [ ] Build expandable issue details view
- [ ] Add loading states and error handling

### Sprint 4: Polish & Edge Cases

- [ ] Handle entries without URLs (channel entries without routing)
- [ ] Support multi-site preview URLs
- [ ] Add settings for WCAG level selection (A, AA, AAA)
- [ ] Add settings to exclude specific rules
- [ ] Test with various entry types and templates

---

## Phase 4: Technical Considerations

### Cross-Origin Challenges

The preview URL might be on a different domain than the CP. Solutions:

1. **Same-domain setup**: Recommend CP and frontend share domain (e.g.,
   `site.com/admin` and `site.com`)
2. **Proxy approach**: PHP controller fetches preview HTML and serves it from CP
   domain
3. **postMessage API**: If frontend can include a small script, communicate
   results back to CP

**Recommended**: Start with same-domain assumption, add proxy fallback for
Phase 2.

### Performance

- axe-core scan typically takes 1-3 seconds
- Show loading indicator during check
- Consider caching results per entry version (optional enhancement)

### Craft Integration Points

| Hook/Event                                | Purpose                      |
| ----------------------------------------- | ---------------------------- |
| `View::EVENT_REGISTER_CP_TEMPLATE_ROOTS`  | Register custom templates    |
| `Entry::EVENT_DEFINE_SIDEBAR_HTML`        | Add button to entry sidebar  |
| Asset bundles                             | Load JS/CSS in control panel |
| `UrlManager::EVENT_REGISTER_CP_URL_RULES` | Register controller routes   |

---

## Phase 5: Future Enhancements (Out of Scope for V1)

- Persist results to database for tracking over time
- Dashboard widget showing site-wide a11y status
- Scheduled background checks
- Integration with CI/CD pipelines
- Custom rule configuration
- PDF/CSV export of issues
- Before/after comparison when fixing issues

---

## Open Questions

1. Should the button appear for all entry types or be configurable per section?
2. What happens for entries that don't have a URL (e.g., structure entries used
   only as parents)?
3. Should editors be able to dismiss/acknowledge specific issues?

---

## Rough Effort Estimate

| Phase                 | Effort       |
| --------------------- | ------------ |
| Research & setup      | 0.5 day      |
| Core plugin structure | 1 day        |
| axe-core integration  | 1-2 days     |
| Results UI            | 1-2 days     |
| Edge cases & polish   | 1 day        |
| **Total**             | **4-6 days** |

---

## Resources

- [axe-core GitHub](https://github.com/dequelabs/axe-core)
- [axe-core API Docs](https://www.deque.com/axe/core-documentation/api-documentation/)
- [Craft Plugin Development](https://craftcms.com/docs/5.x/extend/)
- [WCAG 2.1 Guidelines](https://www.w3.org/TR/WCAG21/)

---

## Appendix: Field-Level Traceability Research

### The Problem

axe-core returns results like:

```json
{
  "id": "image-alt",
  "nodes": [
    {
      "target": ["#main > article > figure:nth-child(3) > img"],
      "html": "<img src=\"/uploads/hero.jpg\">"
    }
  ]
}
```

The editor sees a CSS selector pointing to rendered HTML. They need to know:
**"This is the Hero Image field in the 'Image Gallery' Matrix block (3rd
block)"** so they can fix it in the Craft CP.

### Challenge: The Template Gap

```
┌─────────────────────┐         ┌─────────────────────┐
│   Craft Entry       │         │   Rendered HTML     │
│                     │         │                     │
│ body (Redactor)     │ ──?──▶  │ <div class="prose"> │
│ heroImage (Asset)   │         │   <p>Lorem ipsum... │
│ blocks (Matrix)     │         │   <img src="...">   │
│   └─ block 1        │         │ </div>              │
│   └─ block 2        │         │ <figure>...</figure>│
└─────────────────────┘         └─────────────────────┘
        ▲                                 │
        │         Templates add           │
        │         wrappers, classes,      │
        └─────────────────────────────────┘
                  structure, etc.
```

The template transforms field data in unpredictable ways. There's no built-in
link between rendered DOM and source field.

---

### Approach Comparison

| Approach                        | Template Changes | Accuracy           | Complexity | Recommendation        |
| ------------------------------- | ---------------- | ------------------ | ---------- | --------------------- |
| Data Attributes (manual)        | Required         | High               | Low        | Good for new projects |
| Data Attributes (auto-injected) | Minimal          | High               | Medium     | **Best balance**      |
| Content Fingerprinting          | None             | Medium             | High       | Fallback only         |
| Rich Text Direct Check          | None             | High (for RT only) | Low        | Complementary         |
| Proxy + Source Map              | None             | High               | Very High  | Overkill for V1       |

---

### Approach 1: Automatic Data Attribute Injection (Recommended)

**Concept**: Intercept common Twig patterns and automatically wrap output with
tracing attributes.

#### Implementation Options

**Option A: Twig Extension with Filter**

```twig
{# Developer opts-in per field #}
{{ entry.body|a11yTrace('body') }}
{{ entry.heroImage.one()|a11yTrace('heroImage') }}
```

Outputs:

```html
<div data-a11y-field="body" data-a11y-entry="123">
  <p>Content here...</p>
</div>
```

**Option B: Automatic Wrapping via Behavior/Extension**

Hook into `Element::getFieldValue()` or create a Twig extension that wraps field
output automatically when a special preview parameter is present.

```php
// When ?a11y-trace=1 is in URL (added by our plugin to preview URL)
// Automatically wrap field output

public function getFieldValue(string $handle): mixed
{
    $value = parent::getFieldValue($handle);

    if (Craft::$app->request->getParam('a11y-trace')) {
        return new TracedFieldValue($value, $this->id, $handle);
    }

    return $value;
}
```

The `TracedFieldValue` object would render with wrapper `<span>` or `<div>` tags
containing data attributes.

**Option C: Template Inheritance / Base Macros**

Provide base macros that projects include:

```twig
{% import '_a11y/macros' as a11y %}

{{ a11y.field(entry, 'body') }}
{{ a11y.blocks(entry, 'contentBlocks') }}
```

#### Matrix Block Tracing

For Matrix/Neo blocks, include block ID and type:

```html
<div
  data-a11y-block-id="456"
  data-a11y-block-type="imageGallery"
  data-a11y-field="contentBlocks"
  data-a11y-entry="123"
>
  <!-- block content -->
</div>
```

#### Parsing in Results

When axe-core returns a violation, traverse up from the target element to find
the nearest `data-a11y-*` attributes:

```javascript
function findFieldContext(element) {
  let current = element;
  while (current && current !== document.body) {
    if (current.dataset.a11yField) {
      return {
        entryId: current.dataset.a11yEntry,
        fieldHandle: current.dataset.a11yField,
        blockId: current.dataset.a11yBlockId || null,
        blockType: current.dataset.a11yBlockType || null,
      };
    }
    current = current.parentElement;
  }
  return null; // No tracing info found
}
```

---

### Approach 2: Content Fingerprinting (No Template Changes)

**Concept**: Match rendered content back to field values using text/structure
matching.

#### How It Works

1. Fetch entry's raw field data via Craft API
2. For each a11y violation, extract text content from the target element
3. Search field values for matching text
4. For images, match `src` attribute to Asset URLs

```javascript
// Violation target: <img src="/uploads/hero-image.jpg" alt="">
// Search entry.assets for matching filename
// → "This is likely the 'heroImage' field"
```

#### Limitations

- **Transformed content**: If Twig modifies text, matching fails
- **Duplicate content**: Same text in multiple fields = ambiguous
- **Complex structures**: Nested Matrix blocks are hard to trace
- **Performance**: Requires fetching and parsing all field data

#### When It Works Well

- Simple entries with distinct field content
- Image alt text issues (can match by URL)
- Links (can match by href)

#### Recommendation

Use as a **fallback** when data attributes aren't present. Better than nothing,
but not reliable enough as primary solution.

---

### Approach 3: Rich Text Direct Checking (Complementary)

**Concept**: Check Redactor/CKEditor field content directly, before template
rendering.

#### How It Works

Instead of only checking the rendered page, also check the raw HTML stored in
rich text fields:

```php
$richTextFields = $entry->getFieldLayout()
    ->getFields()
    ->filter(fn($f) => $f instanceof craft\redactor\Field);

foreach ($richTextFields as $field) {
    $html = $entry->getFieldValue($field->handle);
    // Send to JS for axe-core checking, or use server-side checker
}
```

#### Benefits

- **Perfect traceability**: We know exactly which field the HTML came from
- **No template changes**: Works with any template
- **Catches issues early**: Before template transforms

#### Limitations

- Only works for rich text fields (not Assets, Matrix structure, etc.)
- Misses template-added accessibility issues (missing landmarks, etc.)
- HTML is checked in isolation, not in page context

#### Recommendation

Implement as a **complementary check** alongside the full-page scan. Show
results grouped:

- "Issues in 'Body' field content"
- "Issues in rendered page"

---

### Approach 4: Source Map During Render (Advanced)

**Concept**: During template rendering, build a map of which HTML came from
which field.

#### How It Would Work

1. Create custom Twig environment that tracks output origins
2. When `{{ entry.fieldHandle }}` is evaluated, note the byte range in output
3. After render, have a complete map: `bytes 1024-2048 → entry.body`
4. When axe-core reports an issue, look up the byte range

#### Why It's Probably Overkill

- Requires deep Twig internals modification
- Complex to maintain across Craft versions
- Template logic (loops, conditionals) makes mapping complex
- Significant performance overhead

**Not recommended for V1.**

---

### Recommended Implementation Strategy

#### Phase 1: MVP with Optional Data Attributes

1. **Provide Twig helpers** that developers can adopt:

   ```twig
   {{ craft.a11y.wrap(entry.body, 'body') }}
   ```

2. **Document the pattern** for new projects

3. **Results UI shows**:
   - Field name when data attribute found
   - CSS selector as fallback
   - "Add tracing to improve accuracy" hint when no attributes found

#### Phase 2: Enhanced Tracing

1. **Auto-injection mode**: When preview URL includes `?a11y-trace=1`, attempt
   automatic wrapper injection via Twig extension

2. **Content fingerprinting fallback**: For pages without data attributes,
   attempt to match content back to fields

3. **Rich text direct checking**: Scan Redactor/CKEditor fields directly for a
   more complete picture

#### Phase 3: Deep Integration

1. **Click-to-edit**: When viewing a violation with field tracing, provide a
   direct link to that field in the entry editor

2. **Matrix block expansion**: If issue is in a Matrix block, auto-expand that
   block in the editor

3. **Field highlighting**: Highlight the specific field in the CP when viewing
   its violations

---

### Example Results UI with Tracing

```
┌─────────────────────────────────────────────────────────────┐
│  ⚠️  Accessibility Check Results                            │
├─────────────────────────────────────────────────────────────┤
│                                                             │
│  ❌ VIOLATIONS (3)                                          │
│                                                             │
│  ┌─────────────────────────────────────────────────────┐   │
│  │ 🔴 Image missing alt text                           │   │
│  │    Rule: image-alt                                  │   │
│  │    Impact: Critical                                 │   │
│  │                                                     │   │
│  │    📍 Field: heroImage                              │   │
│  │       Entry: "About Us" (ID: 123)                   │   │
│  │       [Edit Field →]                                │   │
│  │                                                     │   │
│  │    Element: <img src="/uploads/team.jpg">           │   │
│  └─────────────────────────────────────────────────────┘   │
│                                                             │
│  ┌─────────────────────────────────────────────────────┐   │
│  │ 🟠 Link text is not descriptive                     │   │
│  │    Rule: link-name                                  │   │
│  │    Impact: Serious                                  │   │
│  │                                                     │
│  │    📍 Field: body (Rich Text)                       │   │
│  │       [Edit Field →]                                │   │
│  │                                                     │   │
│  │    Element: <a href="/page">Click here</a>          │   │
│  └─────────────────────────────────────────────────────┘   │
│                                                             │
│  ┌─────────────────────────────────────────────────────┐   │
│  │ 🟡 Heading levels skipped                           │   │
│  │    Rule: heading-order                              │   │
│  │    Impact: Moderate                                 │   │
│  │                                                     │   │
│  │    📍 Block: "Text Block" (3rd block)               │   │
│  │       Field: contentBlocks (Matrix)                 │   │
│  │       [Edit Block →]                                │   │
│  │                                                     │   │
│  │    Element: <h4>Subheading</h4>                     │   │
│  │    (Previous heading was <h2>)                      │   │
│  └─────────────────────────────────────────────────────┘   │
│                                                             │
└─────────────────────────────────────────────────────────────┘
```

---

### Effort Estimate for Traceability

| Feature                         | Additional Effort       |
| ------------------------------- | ----------------------- |
| Twig helper macros              | 0.5 day                 |
| Data attribute parsing in JS    | 0.5 day                 |
| Content fingerprinting fallback | 1-2 days                |
| Rich text direct checking       | 1 day                   |
| Click-to-edit integration       | 0.5-1 day               |
| **Total for full traceability** | **3-5 additional days** |

---

### Open Questions for Traceability

1. Should tracing be opt-in (developer adds helpers) or opt-out (auto-injection
   by default)?
2. How to handle fields rendered in multiple places on the page?
3. Should we support tracing for related entries (e.g., an Entry field that
   pulls in another entry's content)?
4. What's the acceptable performance overhead for auto-injection?
