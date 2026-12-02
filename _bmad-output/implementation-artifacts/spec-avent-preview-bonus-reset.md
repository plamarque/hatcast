---
title: 'Reset Advent preview day with bonus'
type: 'bugfix'
created: '2026-12-02'
status: 'done'
route: 'oneshot'
review_loop_iteration: 0
context: []
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** Replaying a daily Advent preview fails when its bonus answer exists, preventing review from the initial state.

**Approach:** Reset the current user's daily and bonus answers together when replaying the daily quiz. Reset both answers from either quiz, preserving other users and days. Invalidate pending bonus attempts atomically, and explain the scope before confirmation.

</frozen-after-approval>

## Implementation Notes

Use the existing session lock and transaction; validate the daily replay token before deleting either answer. Keep authorization unchanged.

## Review Triage Log

- Medium, partially addressed: the test verifies all bonus attempts and generations are deleted; a delayed confirmation race is not exercised end to end.
- Medium, partially addressed: the test verifies another member's bonus answer survives; another-day isolation follows the explicit day predicate but is not separately exercised.
- Low, partially addressed: the daily confirmation text is asserted; independent bonus confirmation and a complete browser journey are not newly exercised.
