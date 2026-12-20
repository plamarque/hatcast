---
title: "HatCast | Birthday premieres for La Malice"
status: final
created: 2026-12-20
updated: 2026-12-20
---
# Birthday premieres for La Malice

**Product contract for planning.** HatCast V2, private group use. Source: Patrice’s December 20, 2026 product conversation and [agenda stories 23.18 and 23.20](../../association-groups/epics.md#story-2320--naviguer-dans-mon-agenda-avec-un-calendrier-mensuel). All examples are fictional. No production data or paid service is needed to evaluate this proposal.

## Promise

A member with thirty seconds on a phone can offer a line of improv. At 20:00 the entire troupe can watch what grew from it, guess who wrote it and take the story to rehearsal. The birthday member plays the lead through a fictional character. WhatsApp remains the place for ordinary birthday greetings.

The hardest case is a quiet birthday. A complete, kind surprise must work with a single line and with no contribution at all. Never show missing replies, a popularity count, empty roles, rankings or an invitation to chase other members.

## Journeys

**UJ-1 · A date on my terms.** Camille shares her day and month with La Malice only. She can keep a date-only presence. When she opts into a premiere, she knows who can watch and save it. Her other group sees nothing. On the morning of her birthday she already has a greeting, even if nobody has opened HatCast.

**UJ-2 · A line between two stops.** Julie opens « Le Malice Matin » on the way to work. « Quelle invention vient de faire la une ? » She replies « Le parapluie d’intérieur ». She can contribute again. Léa selects a suggestion. Marc sends only « Merci pour mon premier atelier » privately. They can all close the app immediately.

**UJ-3 · Opening night.** At 20:00 Camille and her group see the same illustrated news bulletin. « Alerte météo. Il va enfin faire sec dans les salons. » Camille watches silently with captions. Julie guesses who picked a second headline. The next day someone saves the short film and reads a one-paragraph premise at rehearsal. Marc’s note appears only in Camille’s loge.

**UJ-4 · A quiet day.** Nobody contributes, or the AI service fails. At 20:00 Camille can still open a finished HatCast piece. A single safe line can carry the whole edition. With no usable lines, a house-made fiction credits HatCast alone and skips guessing. There is no failed quorum to explain.

## Functional requirements

### Control and invitation

**FR1 · Choose per group.** Default to hidden. Accept a valid day and month without a birth year or age. Let each member change or revoke date visibility and participation in collective creation separately. Explain the audience, optional AI processing, downloads and limits of recall before activation. Declining a premiere must leave ordinary greetings possible. Never import dates from agenda recovery or infer them from prior games.

**FR2 · Find the day.** Respect membership, date range and active group filters on Mon agenda. Keep the approved collapsible month and its neutral dots. Place the name, group and permitted actions in the timeline. Avoid event times, availability, ticketing, assignments, public calendars and duplicate cards when navigating months. Birthdays on the same day remain distinct.

**FR3 · Offer immediate warmth.** Show an attention on first visit that day, independent of production. Allow quick reactions, signed recipient-only notes and a quiet dismissal. Keep notes outside the group work, guessing, AI and exports. Respect notification choices. [ASSUMPTION A1] Allow at most one optional discreet push per person that day across birthdays, no automatic reminders or replies, and no identifying lock-screen copy. No WhatsApp integration.

### The troupe creates

**FR4 · Draw a category.** Give contributors a shared surprise category, concealed from the lead before release. Rotate eligible categories to avoid an immediate repeat where alternatives exist. Prepare varied, short French prompts and suggestions using AI where permitted, with an authored reserve. Questions invite absurd answers or optional affectionate references without requiring intimate knowledge. A person can switch prompts or pass.

**FR5 · Contribute in one step.** Accept a suggested answer or a short original line, confirm receipt and offer « Encore une idée ». Keep deliberate repeated contributions from one person distinct and prevent accidental duplicates. Explain how each line may be adapted, credited, processed and downloaded before submission. A member can decline creative participation and still enjoy the film. [ASSUMPTION A2] Let authors withdraw a line before the cutoff. Disclose that editing may leave some material out of a short film.

**FR6 · Finish with available material.** Preserve recognizable source ideas and exact quotes used in the guessing game. Label AI-assisted staging. Never attribute invented connective writing to a member. Compose one complete work with no minimum participation. Plan for a single headline, several independent segments or a bounded selection plus additional safe ideas for rehearsal. Use a finished, locally authored edition if a provider is late, unavailable, unsafe or unaffordable. Include eligible safe lines in that edition where possible.

### Premiere and reuse

**FR7 · Open together at 20:00.** Use the civil date of the celebration. Every currently eligible group member, including noncontributors and the lead, gets access at the same instant and can return later. Hide drafts, credits, media and download links before release. No live attendance requirement. [ASSUMPTION A3] For La Malice use Europe/Paris, passive opening at 18:00 the previous day and creative cutoff at 19:30 on the day. Late visitors may still leave a private note that day. Preserve the published edition across replay and late submissions, subject to safety withdrawals.

**FR8 · Guess optionally.** After viewing, offer the exact used line, distinguish « Qui l’a écrit ? » from « Qui l’a choisi ? », and allow an immediate reveal. One author may appear several times. Use only consenting eligible names as alternatives. Skip the guessing step when no meaningful choice exists. Avoid scores, participant lists and crediting the wrong author. Make clear who wrote the original and which part HatCast staged.

**FR9 · Take it to rehearsal.** All eligible group members can replay and download the short illustrated or motion-design film and a standalone, copyable text. Include transcript, playable premise, characters, constraint and an opening cue. Keep the author game and private messages separate. Preserve intelligibility without sound. Explain group use and the fact that saved copies cannot be recalled.

### Stewardship

**FR10 · Bound AI spending.** The total annual AI envelope across HatCast features for 30 Malicieux is €120–150 (€4–5 per person). Birthdays consume an explicitly bounded share. Count questions, writing, illustrations, audio, video, failures and retries. No paid operation may exceed the authorized available balance, including simultaneous productions. If no bounded allocation exists, use free local fallback. Replays, guesses and downloads never trigger a new generation.

**FR11 · Protect people.** Recheck access after group departure, date withdrawal and safety action, including direct links and saved in-app views. Keep group materials separate. Send only eligible creative content needed for staging. Exclude real portraits, personal dossiers, dates, author identities, Advent anecdotes and private notes from AI input. Screen contributions and outputs for humiliation, sensitive disclosures or fabricated accusations. Provide a report and withdrawal path, withhold unsafe material and replace it safely when possible. [ASSUMPTION A4] Halt an unpublished celebration on full opt-out and remove hosted access to withdrawn content, including dependent exports.

**FR12 · Vary the gift.** Let story and category determine visual rhythm, graphic style, fictional cast and optional narration. Rehearse with Le Malice Matin. The repertoire can include theatrical posters, trailers, wildlife documentaries, predictions, awards and collective stories. Each supported category needs coherent zero-, one- and many-line treatments. A playful hat-and-mask cue may explain an interaction. Keep the troupe’s live master of ceremonies central.

## Quality and acceptance evidence

- **NFR1 · Participation.** In a timed mobile rehearsal, demonstrate an accepted contribution within 30 seconds from the invitation. Exercise suggestion, free text, repeat, pass and no action. Record hesitation and accidental duplicates alongside time.
- **NFR2 · Timing and reliability.** At 19:59:59 Paris time, attempts to access the gift fail. At 20:00 the first authorized read returns the available edition even with the AI provider offline. Test concurrent reads, retry, two birthdays and reopening after midnight.
- **NFR3 · Inclusion.** Use Material 3 controls, French accessible names, 48 dp touch targets, keyboard and screen-reader access. Supply captions, pause, text alternative and reduced motion. Sound starts only by choice.
- **NFR4 · Confidentiality and cost.** With fictitious members in two groups, prove denial outside the group, no note in extracted media or AI inputs, no early leak and no overspend on concurrent retries.
- **NFR5 · Creative fidelity.** Trace each credited line to the exact approved submission and verify that a member can start a scene directly from the exported text. Check the fallback as carefully as the richer film.

Success means a member can offer something quickly, the lead enjoys the gift on a quiet day and the troupe can play it. Ask during rehearsal whether the tone feels affectionate and the creator recognizes their line. Check for pressure to respond, intrusive alerts, embarrassment, inaccessible playback and runaway costs. Participation volume is a poor proxy for delight.

## Boundaries and open decisions

No public gallery, portrait reconstruction, voice cloning, general assistant, learned profiling, autonomous category invention or replacement of live improv. No supplier, purchase, production use or implementation follows from this PRD.

A1–A4 are proposed defaults. Product should revisit them during rehearsal. Before a live pilot, product and operations must specify hosted retention, author-removal handling, the non-leap-year rule for February 29 and the actual AI allocation. Before sending any creative input externally, the team must review provider data handling and cost limits. [Production examples and decision notes](addendum.md) preserve the creative intent.
