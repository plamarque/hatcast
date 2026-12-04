---
title: 'Separate the Advent gift and event settings'
type: 'bugfix'
created: '2026-12-04'
status: 'done'
route: 'oneshot'
review_loop_iteration: 0
context: []
---

<frozen-after-approval reason="human-owned intent">

## Intent

The Advent gift overlaps the event settings button on mobile. Keep the gift beside the account avatar and reserve its space in the event header when it is visible.

</frozen-after-approval>

## Implementation Notes

- The member shell exposes the mobile gift width when it renders the shortcut. The event header adds that width to its existing account reserve.

- The mobile season and troupe headers share the same fixed account controls. Their settings placement and title padding use the same reserve.
- Angular targeted suites passed all 30 tests with Node 22. A Chromium layout fixture using the repository Sass passed 24 cases at 320, 390, 640, and 839 px, with and without the gift. Each visible control received a click. Device validation remains pending.

- Final placement after user feedback: the gift moves left of settings and the settings button keeps its original position. Verified on the real event detail page and accepted on December 4, 2026. The Advent issue was assigned BUG-151 because BUG-148 already identifies the separate show-sharing issue.

## Review Triage Log

- Medium, fixed. Season and troupe settings occupied the gift's fixed slot. Both headers now apply the conditional reserve.
- Medium, verified. Angular unit tests alone do not measure overlap. The Chromium fixture verified disjoint controls and click delivery.
