---
feature_branch: feat/2-27-identifier-les-membres-sur-mobile
baseline_commit: 1182733b5ad587e86f3e63e32342831e878ba7fc
---

# Story 2.27: Identify members on mobile

Status: review

## Story

As a troupe administrator, I want to compare full names, email addresses and account-link status so I can manage the correct membership when names match.

## Acceptance Criteria

1. **Given** two entries with the same name, **when** the administrator views the list, **then** each shows its own address when present and entries without an account say so. An active linked member shows just the name and address.
2. **Given** a narrow viewport and a long name or email, **when** the list renders, **then** both can wrap and one menu contains the existing membership actions.
3. **Given** a removal request, **when** the confirmation opens, **then** it names the selected membership and its address when present.

## Acceptance Criteria — Material 3 (UI)

- **M3-1.** Given membership actions, when displayed, then use Angular Material menu, icon button and existing dialog.
- **M3-2.** Given the updated styles, when applying colors, then use Material theme tokens.
- **M3-3.** Given a viewport at or below 480px, when the list renders, then identity is legible and the menu has a 48px target and a French accessible name.
- **M3-4.** Global navigation is outside the story scope.
- **M3-5.** Given the implementation, when verifying it, then use the [HatCast M3 checklist](../../docs/v2/technical/FRONTEND_UI.md) and UX-DR11.

## Tasks

- [x] Refactor the member row and actions under `apps/web/src/app/pages/admin-membres/`.
- [x] Display the address in the read-only edit detail and identify the selected row on removal.
- [x] Verify list, edit and removal flows.

## Verification

- 32 targeted Angular tests passed using Node 22.
- The [Playwright evidence](e2e-evidence/2-27-identifier-les-membres-sur-mobile.json) records four passing checks, including troupe removal at a 360px viewport with the selected account email visible both in the list and the confirmation.
- Material checklist applied to the menu, icon button, existing dialog, theme tokens, French accessible name and mobile target. Global navigation is outside the story scope.
- Patrice validated the updated mobile layout on his phone through the Tailscale preview.
