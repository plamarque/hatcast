# Configuration scope and event behavior

Product meaning of the accepted defaults and preservation rules. Technical
resolution, transition and authorization invariants are in the adopted
architecture companion.

## Season agenda

Nature is independent of equity category and response mode. Each reusable event type belongs to a nature and may be selected only for an event of that nature. Use specialized forms in the shared
event editor and timeline without requiring a custom type or role for information
or simple availability. Editor fields must be applicable to the selected nature and type. Ticketing is restricted to shows, independent of the participation mode. Hidden fields cannot require input or submit stale values. Keep creation within the authorized season. Unknown times
stay unspecified. Lists and counts include ongoing events through their end date.
Season organizers can edit general event details throughout their own season,
including events created by others. Archive, organizer administration and
category administration remain subject to their existing permissions.

| Mode | Member experience | Organizer outcome |
|---|---|---|
| Information | Infos only, no response action, task or availability reminder | Publish internally without opening availability. Reject response writes. |
| Simple availability | Infos and Dispos. Members and authorized proxies use the same response rules. | Count each eligible person once by current answer. Missing answers remain distinct from refusals. Only explicit team formation allows selection of N available people. Counting alone creates no commitment, task or team alert. |
| Choices or show roles | Infos and Dispos. Offer one or several role choices, unavailable or unanswered. Équipe is applicable when a selection is undertaken. A wish does not reserve a place. | Offer choices or show roles with event-specific needs, including multiple training session choices. Per-role counts and a unique count of people are available. For workshops and training, the organizer may stop at the survey or explicitly proceed to manual selection; confirmation, refusal and replacement rules apply to actual selections. |

Home, agenda and event details agree on actions and counts. Keep existing
notification triggers, preferences and audit rules. No invitation rights change.
Member publication alone never authorizes public listing. An event that only collects role wishes must not create assignments, confirmation tasks or incomplete-team alerts. Session names are choice labels; they do not establish independent calendar start times.

For a workshop role with 12 places, 20 wishes are valid and the organizer can
validate 9 assignments. Reject a thirteenth assignment even under concurrent
edits. Unused capacity triggers no vacancy reminder. Uncapped roles allow
selection from the first wish. Renaming a catalog role preserves wishes and
assignments. Reject roles from another group.

## Configuration defaults

Draw, volunteer, role and confirmation settings apply only to events with
selection. They cannot turn an announcement or a simple response into a candidacy.

| Setting | Configuration authority/scope | Effective event behavior |
|---|---|---|
| Random draw | Type or format with applicable defaults | New shows inherit the show default. Generic selection requires explicit compatible draw configuration. Preserve historical rules. |
| Volunteer obligation | One troupe default for shows only | Resolve for each new event; older rules remain effective. |
| Confirmation | Type chooses required, not required or group default | Resolve at creation; later defaults do not alter that event. |
| Default role needs | Group-owned type template | Copy as event needs; explicit event needs remain editable and are not overwritten by a default change. |
| Vocabulary | Association profile and item context | Use the terms in the glossary, including in generated text. |
| Team formation | Type or format | Manual assignment stays available with either automatic method. |
| Choice identity | Type or individual event | Explicit reuse across types preserves identity. Matching names alone never link choices. Capacities belong to the offer. |

Existing events preserve effective rules. New shows initially enable draw,
require volunteering when volunteer places are offered, and require
confirmation by default. A group administrator may change defaults; those
changes affect new events, not older ones. A group draw-default change is not a
kill switch for older events. Preserve event rules without creating a per-event
confirmation or volunteer-override editor. Categories and statistical filters
remain available with or without draw.

For a selection without confirmation, organizer validation establishes an engagement
labelled **sélectionné**, distinct from **confirmé**. The member receives an
informational notification, can withdraw, and receives no confirmation task or
request. Unlock preserves engagements; revalidation without changes is silent;
withdrawal frees the place and is not reversed by revalidation. Validated
replacements notify the incoming and outgoing people; draft edits are silent.
Neither selection nor confirmation proves actual attendance.

| Given / When | Expected |
|---|---|
| An existing draw-enabled show with inherited settings and a newly disabled troupe draw default | Existing event retains draw; a new event uses disabled draw. |
| A type inherits the group confirmation default; the group default changes | Existing event retains its effective rule; new events resolve the updated default. |
| A type explicitly chooses confirmation; the group default changes | New events retain that explicit type choice. |
| An organizer validates a no-confirmation selection | Selected people are informed, without a second response; withdrawal remains possible. |
| Group volunteering becomes optional | New applicable events accept player-only, volunteer-only or both self/proxy answers when offered; older events retain their policy. |
| A selection has disabled draw | Manual selection, category editing, statistics and participation colors remain. |
| A role is archived | It is not offered for new event needs; existing event needs and their candidacies/assignments remain usable. |
| Generic wording is introduced | Screens use contextual labels; personal content and audit snapshots are preserved. |

Reject draw and simulation unless the selection explicitly permits them.
For events with draw disabled, expose no probabilities in candidate lists, responses or snapshots. Keep
non-show roles in general reporting without affecting show history, equity,
replay warnings or statistics in views or exports. On draw-enabled shows,
include all offered roles, including custom ones.
