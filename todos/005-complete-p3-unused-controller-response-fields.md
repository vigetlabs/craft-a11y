---
status: complete
priority: p3
issue_id: "005"
tags: [code-review, php, yagni]
dependencies: []
---

# Remove unused response fields from CheckController

## Problem Statement

The `CheckController::actionPreviewUrl()` response includes `mode` and `siteId` fields that are never read by the JavaScript client. These are YAGNI — `mode: 'iframe'` hints at future scan modes that don't exist, and `siteId` is already available from the container's `data-site-id` attribute.

## Findings

- `src/controllers/CheckController.php:69` - `'mode' => 'iframe'` never read by JS
- `src/controllers/CheckController.php:71` - `'siteId' => $entry->siteId` never read by JS
- `resources/js/a11y-checker.js:451` - Only `response.data.url` is used

## Proposed Solutions

### Option 1: Remove unused fields

**Approach:** Change response to return only `url`.

```php
return $this->asJson([
    'url' => $previewUrl,
]);
```

**Effort:** 5 minutes | **Risk:** Low

## Acceptance Criteria

- [ ] Controller only returns `url` in response
- [ ] JS scan flow still works correctly

## Work Log

### 2026-02-16 - Initial Discovery

**By:** Claude Code (code review) - Simplicity reviewer flagged as YAGNI.
