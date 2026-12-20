---
name: HatCast birthday premieres
status: final
updated: 2026-12-20
sources:
  - DESIGN.md
  - ../../association-groups/epics.md
  - ../../prds/prd-hatcast-birthdays-2026-12-20/prd.md
---
# Birthday experience

## Foundation

Mobile-first Angular Material 3 PWA. [DESIGN.md](DESIGN.md) owns appearance. UX-DR11 and the existing member shell apply. Preserve the approved 23.20 month interaction when available. All examples use fictional people. [ASSUMPTION] Pilot with *Le Malice Matin*. The illustrative cutoff is 19:30 in Europe/Paris. The group premiere is at 20:00 Paris time. Take opening and closing states from the server.

## Information Architecture

| Entry | Destination | Return |
|---|---|---|
| Account, group preferences | Birthday sharing and surprise choices, notification preference | Saved scope in plain French |
| Mon agenda or Home | Birthday detail scoped to one person, group and occurrence | Restore date, filters, month expansion, focus and scroll |
| Detail for peers | Separate creative answer and private message actions | Confirmation and optional repeat |
| Detail for recipient | Morning attention and private loge | Same occasion after the reveal |
| Released occasion | Player, readable edition, rehearsal text, downloads, optional author game | Replay from authorized history |

No new global tab. Keep WhatsApp independent. No automated forwarding, address book import or public link.

## Voice and Tone

Use friendly French tutoiement. Joke about the fictional situation. Never pressure the group, expose a quorum, or suggest that someone wrote a generated greeting. Mention AI assistance plainly. Keep lock-screen copy discreet, e.g. « Une petite attention à préparer dans HatCast ? » No per-answer alerts or automatic reminders to nonparticipants.

## Component Patterns

- **Preferences.** Day and month only. Default private. Let a member share the date per group and separately opt into the collective gift. Explain troupe viewing and downloads before opt-in. Warn that copies already downloaded cannot be recalled. Provide an equally discoverable way to withdraw. A date alone authorizes no surprise.
- **Agenda.** Use the 23.20 neutral day marker rule for eligible rows, with all details in the timeline. Apply the same visibility to dots, accessible counts and rows. No RSVP, casting or event edit controls. Two birthdays on one date open distinct gifts.
- **Composer.** « Qu’a inventé Thomas pour rester au sec chez lui ? » Give one short field, « Une autre question », « Des idées » and « Envoyer ». A suggestion selects an editable answer. Only explicit submission sends it. Label the audience before entry, e.g. « L’IA peut intégrer ton idée au cadeau. La troupe pourra le télécharger et découvrir ton nom dans le jeu. » Keep « Un mot pour Thomas seulement » separate, signed, excluded from AI, game and exports.
- **Player.** « Lancer la vidéo » and « Lire l’histoire » are peers. Keep captions, pause, replay and sound controls available. Offer « Télécharger la vidéo » and « Récupérer la fiche d’impro » to authorized members including noncontributors. The text includes the premise, roles, constraints, original punchline and a playable opening. Exclude private notes and author keys.
- **Game.** Offer « Qui a écrit ça ? » after discovery. Quote the original verbatim. Use « Qui a choisi cette idée ? » for an unchanged suggestion. Let members reveal directly, even with insufficient eligible distractors. Never identify an author of a generated transition or include it as a guessing item.

## State Patterns

| State | Behavior |
|---|---|
| Loading or uncertain access | Neutral progress. Remove prior occasion content on context change. |
| Morning | « Joyeux anniversaire Thomas ! » Show an immediate standalone attention. Keep creative prompts, names of participants and material secret from the lead. |
| Answer accepted | « C’est envoyé ! » Offer « Encore une idée » and « Terminer ». Suppress repeat solicitation. |
| Network failure | Keep the unsent draft in the active form and offer « Réessayer ». Avoid duplicate submission. Never show success while offline. |
| Cutoff during editing | « Le montage a commencé. Ton idée n’a pas été envoyée. » Offer the private note separately. Never transfer text automatically. |
| In production | « Rendez-vous à 20 h, heure de Paris. » Refresh on return. No preview in poster, notification, download or accessible text. |
| Released | Refresh in place without stealing focus. Replay later. Zero eligible lines yields a self-contained HatCast gift without the game. One line earns a complete short edition. No empty slots. |
| Media unavailable | Present the approved readable fallback immediately. Keep any available accessible downloads. Hide unavailable actions with an explanation. No regeneration button. |
| Access withdrawn | Remove content, labels and actions. A stale link says « Ce contenu n’est plus disponible. » |

## Interaction Primitives

Use Material form fields, buttons, lists and the shared dialog dismiss pattern. No nested actions or gesture-only interactions. A single submit stays pending until acknowledged. Keep focus on the changed prompt after a reroll. Escape or Back restores the source control when still available.

## Accessibility Floor

Target {spacing.target} square or larger. Visible keyboard focus, French accessible names, decorative icons hidden, inline errors tied to fields and polite announcements for confirmations. Supply captions, spoken and visual cues in the transcript, and a static alternative without playback. No autoplay, flashing, forced countdown or timed answers. Respect reduced motion by skipping decorative movement and offering the static edition immediately.

## Responsive & Platform

Verify narrow phones at 320–480 px with keyboard open and 200% zoom. Preserve top app bar, existing rail rules at 840 px and desktop keyboard access. Test a six-week month, long names, constrained bandwidth, app resume across 20:00, two accounts on one device, and a stale notification after opt-out. These are acceptance scenarios, not executed tests.

## Key Flows

1. **Thomas chooses his audience.** He opens account preferences, shares 17 June only with La Malice and accepts group downloads. His other group sees no trace. On his birthday he opens the greeting and reads his private note before rehearsal.
2. **Julie has thirty seconds.** She selects Thomas in the timeline, chooses « Le parapluie d’intérieur » and sends. **One answer completes her participation.** She can leave, write privately, or submit another idea.
3. **The troupe watches at 20 h.** Thomas and Léa, who contributed nothing, open the same edition. **An umbrella unfolds over a dry living room.** Léa guesses Julie, then downloads the rehearsal sheet. « Tu joues la météo. Thomas vend des parapluies. Première réplique — Il pleut dans trois minutes, promis. » Thomas can replay the show later. Only he can open his loge.
