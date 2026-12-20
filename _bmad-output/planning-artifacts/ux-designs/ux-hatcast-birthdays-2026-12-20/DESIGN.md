---
name: HatCast birthday premieres
description: Familiar HatCast controls frame a different short illustrated performance each time.
status: final
updated: 2026-12-20
sources:
  - ../../association-groups/epics.md
  - ../../../../docs/v2/technical/FRONTEND_UI.md
  - ../../prds/prd-hatcast-birthdays-2026-12-20/prd.md
colors: {}
typography: {}
rounded: {}
spacing:
  target: 48px
components:
  premiere-action:
    minHeight: "{spacing.target}"
---
# Birthday premieres

## Brand & Style

Keep the everyday app quiet. Let the fiction take over **inside the gift**. The birthday member leads the story as a fictional character. Visual references come from the plot and props. No likeness, photo, cloned voice or costume based on a member is needed. A hat and mask may tip once beside a useful cue. Omit the character if the cue reads well alone. No permanent host, conversation surface or additional navigation.

## Colors

Inherit the active Angular Material 3 scheme. Use surface and on-surface for reading, primary and on-primary for the main action, error plus text for failure, all through `--mat-sys-*`. Preserve neutral month dots. Birthday rows have no availability gradients. Art direction stays inside exported frames. Keep controls on a solid theme surface outside the artwork. Require at least 4.5:1 for normal text and 3:1 for large text and meaningful graphics, including subtitles over moving backgrounds.

## Typography

Inherit M3 title-medium for a prompt or timeline heading, body-large for the answer and reading view, label-large for controls. Let long names and French copy wrap. Keep headlines in the video brief and provide all story text as selectable HTML.

## Layout & Spacing

Use the host page gutters, a single reading column, and {spacing.target} minimum touch dimensions. Above the keyboard, keep the prompt, answer and send action reachable by scrolling. Preserve the whole video frame at every aspect ratio.

## Elevation & Depth

Use the surrounding timeline and hub card elevations. Reserve overlaid layers for standard Material dialogs. The player lives in the page.

## Shapes

Inherit existing card, field and button shapes. Avoid custom birthday chrome.

## Components

| Surface | Visual order |
|---|---|
| Agenda | Birthday label with name, group, detail affordance. Same density as an all-day row. |
| Home | Temporary invitation or greeting, one primary action and a quiet dismissal. Outside required actions. |
| Composer | Audience, question, field, optional suggestions, submission. Give the private note its own titled form. |
| Premiere | Title naming the lead, still frame, play and read actions, downloads, optional guessing game. |
| Guess | One original line, wrapping names or direct reveal, feedback in place. |

## Do's and Don'ts

[ASSUMPTION] For *Le Malice Matin*, a paper city unfolds as a giant indoor umbrella opens over a single house. A weather map stays blank for one beat before « Aucune pluie signalée dans le salon. » For a story about pigeons, use an overhead traffic map with circling cutouts. A shared category can support different visual jokes. Avoid applying one birthday intro, palette or confetti loop to every story. Never turn cast size into a visible progress indicator.
