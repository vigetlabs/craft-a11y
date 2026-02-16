---
status: pending
priority: p3
issue_id: "013"
tags: [code-review, php, semantics]
dependencies: []
---

# Use NotFoundHttpException for missing entries

## Problem Statement

The controller throws `ForbiddenHttpException` (403) when an entry is not found. Semantically, this should be `NotFoundHttpException` (404). The 403 on line 41 for the permission check is correct; using 403 for both conflates authorization with existence.

Note: The security reviewer pointed out that using 403 for "not found" can be a deliberate anti-enumeration pattern. Either choice is defensible.

## Findings

- `src/controllers/CheckController.php:35-37` - `ForbiddenHttpException('Entry not found.')`
- `src/controllers/CheckController.php:40-42` - `ForbiddenHttpException('You do not have permission...')` (correct)

## Proposed Solutions

### Option 1: Change to NotFoundHttpException

**Approach:** Use `yii\web\NotFoundHttpException` for the entry-not-found case.

**Effort:** 5 minutes | **Risk:** Low

### Option 2: Keep as-is (anti-enumeration)

**Approach:** Returning 403 for both "not found" and "not authorized" prevents entry ID enumeration.

**Effort:** 0 | **Risk:** Low

## Acceptance Criteria

- [ ] HTTP status codes are semantically appropriate

## Work Log

### 2026-02-16 - Initial Discovery

**By:** Claude Code (code review) - Architecture reviewer flagged; security reviewer noted the anti-enumeration benefit.
