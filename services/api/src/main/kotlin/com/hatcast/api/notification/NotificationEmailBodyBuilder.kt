package com.hatcast.api.notification

import com.hatcast.api.composition.SlotParticipationStatus
import com.hatcast.api.event.EventEntity
import com.hatcast.api.event.EventVocabulary
import com.hatcast.api.notification.NotificationEmailHtml.EmailVariant
import com.hatcast.api.notification.NotificationEmailHtml.EventEmailContext
import com.hatcast.api.role.RoleLabels
import com.hatcast.api.user.MemberGender
import org.springframework.stereotype.Component

@Component
class NotificationEmailBodyBuilder(
    private val emailProperties: NotificationEmailProperties,
    private val payloadBuilder: NotificationPayloadBuilder,
) {
    fun buildPollHtml(payload: NotificationPayload, category: NotificationCategory): String {
        val origin = emailProperties.publicWebOrigin
        return NotificationEmailHtml.wrap(
            headline = payload.title,
            variant = EmailVariant.ACTION,
            publicWebOrigin = origin,
            greetingHtml = "",
            bodyParagraphs = listOf(NotificationEmailHtml.paragraph(payload.body)),
            ctaHtml = NotificationEmailHtml.ctaBlock(NotificationEmailHtml.joinOrigin(origin, payload.url), payload.url),
            footerHtml = NotificationEmailHtml.standardPreferencesFooter(origin, preferenceCategoryLabel(category)),
        )
    }

    fun buildInvitationHtml(
        recipientName: String,
        troupeName: String,
        relativeUrl: String,
        contextLabel: String? = null,
        readOnly: Boolean = false,
    ): String {
        val absoluteUrl = NotificationEmailHtml.joinOrigin(emailProperties.publicWebOrigin, relativeUrl)
        val context = contextLabel?.trim()?.takeIf { it.isNotEmpty() }
        val invitation =
            if (readOnly) {
                "${NotificationEmailHtml.bold(troupeName)} t’invite à découvrir la troupe sur HatCast."
            } else if (context == null) {
                "${NotificationEmailHtml.bold(troupeName)} t’invite à la rejoindre sur HatCast."
            } else {
                "${NotificationEmailHtml.bold(troupeName)} t’invite à rejoindre " +
                    "${NotificationEmailHtml.bold(context)} sur HatCast."
            }
        return NotificationEmailHtml.wrap(
            headline = "Une invitation sur HatCast",
            variant = EmailVariant.TRANSACTIONAL,
            publicWebOrigin = emailProperties.publicWebOrigin,
            greetingHtml = NotificationEmailHtml.greeting(recipientName),
            bodyParagraphs = listOf(
                NotificationEmailHtml.paragraphHtml(invitation),
                NotificationEmailHtml.paragraph(
                    if (readOnly) {
                        "Connecte-toi ou crée ton compte pour consulter la troupe en lecture seule."
                    } else if (context == null) {
                        "Retrouve la troupe et les informations qui te concernent en te connectant ou en créant ton compte."
                    } else {
                        "Retrouve les informations qui te concernent en te connectant ou en créant ton compte."
                    },
                ),
            ),
            ctaHtml = NotificationEmailHtml.ctaBlock(absoluteUrl, relativeUrl),
            footerHtml = NotificationEmailHtml.invitationFooter(troupeName),
        )
    }

    fun buildHtml(
        intent: NotificationIntent,
        event: EventEntity,
        recipientName: String,
        recipientGender: MemberGender?,
        category: NotificationCategory,
        roleKey: String?,
        actorDisplayName: String?,
        proxyChangeSummary: ProxyChangeSummary?,
        customMessageBody: String?,
        eventDetailsChangeSummary: EventDetailsChangeSummary?,
        reasonSummary: String?,
        reminderWindow: NotificationReminderWindow?,
        relativeUrl: String,
    ): String {
        val words = EventVocabulary.forEvent(event)
        val eventTitle = event.title
        val eventDate = payloadBuilder.formattedEventDate(event)
        val roleLabel =
            roleKey?.let { key ->
                RoleLabels.label(key, MemberGender.effective(recipientGender), catalog = event.season.troupe.roleCatalog)
            }
        val actor = actorDisplayName?.trim()?.takeIf { it.isNotEmpty() } ?: "Un orga"
        val troupeName = event.season.troupe.name
        val seasonTitle = event.season.title

        val detailsCardHtml: String? =
            when (intent) {
                NotificationIntent.PROXY_AVAILABILITY_RECORDED ->
                    buildProxyAvailabilityDetailsCard(proxyChangeSummary as? ProxyChangeSummary.Availability)
                NotificationIntent.EVENT_DETAILS_CHANGED ->
                    buildEventDetailsCard(eventDetailsChangeSummary)
                NotificationIntent.TEAM_REGRESSED ->
                    buildTeamRegressedDetailsCard(reasonSummary)
                else -> null
            }

        val paragraphs =
            when (intent) {
                NotificationIntent.AVAILABILITY_OPENED ->
                    availabilityOpenedParagraphs(eventTitle, eventDate, words)
                NotificationIntent.MANUAL_AVAILABILITY_ANNOUNCE ->
                    manualAvailabilityAnnounceParagraphs(
                        eventTitle,
                        eventDate,
                        customMessageBody,
                        words,
                    )
                NotificationIntent.MANUAL_AVAILABILITY_NUDGE ->
                    availabilityNudgeParagraphs(eventTitle, eventDate, prefix = null, words = words)
                NotificationIntent.AVAILABILITY_PENDING_REMINDER ->
                    availabilityNudgeParagraphs(eventTitle, eventDate, prefix = "Rappel automatique — ", words = words)
                NotificationIntent.CONFIRMATION_REQUEST ->
                    confirmationRequestParagraphs(eventTitle, eventDate, roleLabel, recipientGender, words)
                NotificationIntent.RECONFIRMATION_REQUEST ->
                    reconfirmationRequestParagraphs(eventTitle, eventDate, roleLabel)
                NotificationIntent.REMOVED_FROM_COMPOSITION ->
                    removedFromCompositionParagraphs(eventTitle, eventDate, roleLabel, words)
                NotificationIntent.ASSIGNEE_PRESENCE_REMINDER ->
                    assigneePresenceReminderParagraphs(
                        eventTitle,
                        eventDate,
                        roleLabel,
                        recipientGender,
                        reminderWindow,
                    )
                NotificationIntent.TEAM_COMPLETE_MEMBER ->
                    teamCompleteMemberParagraphs(eventTitle, eventDate)
                NotificationIntent.PROXY_AVAILABILITY_RECORDED ->
                    proxyAvailabilityParagraphs(
                        actor,
                        proxyChangeSummary as? ProxyChangeSummary.Availability,
                        words,
                    )
                NotificationIntent.PROXY_CONFIRMATION_RECORDED ->
                    proxyConfirmationParagraphs(
                        eventTitle,
                        eventDate,
                        actor,
                        roleLabel,
                        proxyChangeSummary as? ProxyChangeSummary.Participation,
                    )
                NotificationIntent.EVENT_DETAILS_CHANGED ->
                    eventDetailsChangedParagraphs(words)
                NotificationIntent.EVENT_ARCHIVED ->
                    eventArchivedParagraphs(eventTitle, eventDate, words)
                NotificationIntent.EVENT_DRAFT_CREATED ->
                    eventDraftCreatedParagraphs(
                        eventTitle,
                        eventDate,
                        actor,
                        troupeName,
                        seasonTitle,
                        recipientGender,
                        words,
                    )
                NotificationIntent.COMPOSITION_SHARED ->
                    compositionSharedParagraphs(eventTitle, eventDate, actor, words)
                NotificationIntent.SLA_OPEN_AVAILABILITY ->
                    slaOpenAvailabilityParagraphs(eventTitle, eventDate, words)
                NotificationIntent.COMPOSITION_INCOMPLETE_WEEKLY ->
                    compositionIncompleteWeeklyParagraphs(eventTitle, eventDate, words)
                NotificationIntent.COMPOSITION_INCOMPLETE_DAILY_J7 ->
                    compositionIncompleteDailyJ7Paragraphs(eventTitle, eventDate, words)
                NotificationIntent.TEAM_COMPLETE ->
                    teamCompleteParagraphs(eventTitle, words)
                NotificationIntent.TEAM_REGRESSED ->
                    teamRegressedParagraphs(eventTitle, eventDate, words)
                NotificationIntent.TEAM_VALIDATED_FYI,
                NotificationIntent.POLL_INVITATION,
                NotificationIntent.POLL_MANUAL_REMINDER,
                NotificationIntent.POLL_AUTO_REMINDER,
                NotificationIntent.POLL_ALL_ANSWERED,
                NotificationIntent.POLL_CLOSED,
                NotificationIntent.ORGANIZER_SCOPE_GRANTED,
                ->
                    error("Use dedicated builder for $intent")
            }

        return renderEmail(
            intent = intent,
            reminderWindow = reminderWindow,
            recipientName = recipientName,
            paragraphs = paragraphs,
            detailsCardHtml = detailsCardHtml,
            relativeUrl = relativeUrl,
            category = category,
            eventContext =
                EventEmailContext(
                    eventTitle = eventTitle,
                    eventDate = eventDate,
                    troupeName = troupeName,
                    seasonTitle = seasonTitle,
                    roleBadge = roleLabel,
                    horizonBadge = horizonBadgeFor(reminderWindow),
                    vocabulary = words,
                ),
        )
    }

    fun buildOrganizerScopeGrantedHtml(
        recipientName: String,
        recipientGender: MemberGender?,
        roleLabel: String,
        scopeName: String,
    ): String {
        val nominated = NotificationGenderCopy.nominatedPastParticiple(recipientGender)
        val paragraphs =
            listOf(
                NotificationEmailHtml.paragraphHtml(
                    "Tu viens d'être $nominated ${NotificationEmailHtml.bold(roleLabel)} " +
                        "pour ${NotificationEmailHtml.bold(scopeName)} sur HatCast.",
                ),
                NotificationEmailHtml.paragraph(
                    "En tant qu'orga, tu peux activer les alertes qui t'intéressent depuis ton compte.",
                ),
            )
        val relativeUrl = "/compte/notifications"
        val absoluteUrl = NotificationEmailHtml.joinOrigin(emailProperties.publicWebOrigin, relativeUrl)
        return NotificationEmailHtml.wrap(
            headline = roleLabel.replaceFirstChar { it.uppercase() },
            variant = EmailVariant.TRANSACTIONAL,
            publicWebOrigin = emailProperties.publicWebOrigin,
            greetingHtml = NotificationEmailHtml.greeting(recipientName),
            bodyParagraphs = paragraphs,
            ctaHtml = NotificationEmailHtml.ctaBlock(absoluteUrl, relativeUrl),
            footerHtml = NotificationEmailHtml.organizerScopeGrantedFooter(emailProperties.publicWebOrigin),
        )
    }

    private fun renderEmail(
        intent: NotificationIntent,
        reminderWindow: NotificationReminderWindow?,
        recipientName: String,
        paragraphs: List<String>,
        detailsCardHtml: String?,
        relativeUrl: String,
        category: NotificationCategory,
        eventContext: EventEmailContext,
    ): String {
        val absoluteUrl = NotificationEmailHtml.joinOrigin(emailProperties.publicWebOrigin, relativeUrl)
        val variant = variantFor(intent)
        val isOutline = variant == EmailVariant.GOOD_NEWS
        return NotificationEmailHtml.wrap(
            headline = headlineFor(intent, eventContext.eventTitle, reminderWindow, eventContext.vocabulary),
            variant = variant,
            publicWebOrigin = emailProperties.publicWebOrigin,
            greetingHtml = NotificationEmailHtml.greeting(recipientName),
            bodyParagraphs = paragraphs,
            ctaHtml = NotificationEmailHtml.ctaBlock(absoluteUrl, relativeUrl, outline = isOutline, vocabulary = eventContext.vocabulary),
            footerHtml =
                NotificationEmailHtml.standardPreferencesFooter(
                    emailProperties.publicWebOrigin,
                    preferenceCategoryLabel(category, eventContext.vocabulary),
                    troupeName = eventContext.troupeName,
                ),
            eventContext = eventContext,
            detailsCardHtml = detailsCardHtml,
        )
    }

    // ── Paragraph builders ────────────────────────────────────────────────────

    private fun availabilityOpenedParagraphs(
        eventTitle: String,
        eventDate: String,
        words: EventVocabulary,
    ): List<String> =
        listOf(
            NotificationEmailHtml.paragraphHtml(
                "Les orgas ont ouvert la collecte des disponibilités pour ${words.definiteEvent} " +
                    "${NotificationEmailHtml.bold(eventTitle)}, prévu le ${NotificationEmailHtml.bold(eventDate)}.",
            ),
            NotificationEmailHtml.paragraph(
                "Merci d'indiquer si tu es disponible ou non. ☝️ Même un « pas dispo » aide l'équipe à s'organiser.",
            ),
        )

    private fun manualAvailabilityAnnounceParagraphs(
        eventTitle: String,
        eventDate: String,
        customMessageBody: String?,
        words: EventVocabulary,
    ): List<String> {
        val custom = customMessageBody?.trim()?.takeIf { it.isNotEmpty() }
        if (custom != null) {
            return listOf(NotificationEmailHtml.paragraph(custom))
        }
        return availabilityOpenedParagraphs(eventTitle, eventDate, words)
    }

    private fun availabilityNudgeParagraphs(
        eventTitle: String,
        eventDate: String,
        prefix: String?,
        words: EventVocabulary,
    ): List<String> {
        val intro =
            buildString {
                if (prefix != null) {
                    append(prefix)
                }
                append("Ta disponibilité n'est pas encore renseignée pour ")
                append(eventTitle)
                append(" le ")
                append(eventDate)
                append(".")
            }
        return listOf(
            NotificationEmailHtml.paragraph(intro),
            NotificationEmailHtml.paragraph(
                if (words.show) "Peux-tu répondre dès que possible ? Les orgas s'appuient sur ces réponses pour monter la composition."
                else "Peux-tu répondre dès que possible ? Les orgas s’appuient sur ces réponses pour préparer l’événement.",
            ),
        )
    }

    private fun confirmationRequestParagraphs(
        eventTitle: String,
        eventDate: String,
        roleLabel: String?,
        recipientGender: MemberGender?,
        words: EventVocabulary,
    ): List<String> {
        val selected = NotificationGenderCopy.selectedPastParticiple(recipientGender)
        val rolePart = roleLabel?.let { NotificationEmailHtml.bold(it) } ?: "participant·e"
        return listOf(
            NotificationEmailHtml.paragraphHtml(
                "Tu es $selected comme $rolePart pour ${NotificationEmailHtml.bold(eventTitle)} " +
                    "le ${NotificationEmailHtml.bold(eventDate)}.",
            ),
            NotificationEmailHtml.paragraph(
                "La ${words.selection} a été validée : merci de confirmer que tu es toujours partant·e, " +
                    "ou de décliner si tu n'es plus disponible.",
            ),
        )
    }

    private fun reconfirmationRequestParagraphs(
        eventTitle: String,
        eventDate: String,
        roleLabel: String?,
    ): List<String> {
        val rolePart = roleLabel?.let { NotificationEmailHtml.bold(it) } ?: "assigné·e"
        return listOf(
            NotificationEmailHtml.paragraphHtml(
                "Tu es attendu·e pour ${NotificationEmailHtml.bold(eventTitle)} le " +
                    "${NotificationEmailHtml.bold(eventDate)}.",
            ),
            NotificationEmailHtml.paragraphHtml(
                "Tu es toujours $rolePart, mais ta confirmation doit être renouvelée.",
            ),
        )
    }

    private fun removedFromCompositionParagraphs(
        eventTitle: String,
        eventDate: String,
        roleLabel: String?,
        words: EventVocabulary,
    ): List<String> {
        val rolePart = roleLabel?.let { " en tant que ${NotificationEmailHtml.bold(it)}" }.orEmpty()
        return listOf(
            NotificationEmailHtml.paragraphHtml(
                "La ${words.selection} de ${NotificationEmailHtml.bold(eventTitle)} le " +
                    "${NotificationEmailHtml.bold(eventDate)} a été mise à jour. " +
                    "Malheureusement, tu ne fais plus partie de la ${words.selection}$rolePart.",
            ),
            NotificationEmailHtml.paragraph(
                "Pour en savoir plus, rapproche-toi des organisateur·ices ${words.ofEvent}. " +
                    "Tu peux aussi consulter la ${words.selection} actuelle sur HatCast.",
            ),
        )
    }

    private fun assigneePresenceReminderParagraphs(
        eventTitle: String,
        eventDate: String,
        roleLabel: String?,
        recipientGender: MemberGender?,
        reminderWindow: NotificationReminderWindow?,
    ): List<String> {
        val enrolled = NotificationGenderCopy.enrolledPastParticiple(recipientGender)
        val rolePart = roleLabel?.let { NotificationEmailHtml.bold(it) } ?: "participant·e"
        val horizon =
            when (reminderWindow) {
                NotificationReminderWindow.DAYS_1 -> " (dans 1 jour)"
                NotificationReminderWindow.DAYS_7 -> " (dans 7 jours)"
                else -> ""
            }
        return listOf(
            NotificationEmailHtml.paragraphHtml(
                "Pour rappel, tu es $enrolled comme $rolePart pour ${NotificationEmailHtml.bold(eventTitle)} " +
                    "le ${NotificationEmailHtml.bold(eventDate)}$horizon.",
            ),
            NotificationEmailHtml.paragraph(
                "Si tu es toujours disponible, tu n'as rien à faire. Sinon, merci de décliner au plus vite " +
                    "pour libérer ta place.",
            ),
        )
    }

    private fun teamCompleteMemberParagraphs(
        eventTitle: String,
        eventDate: String,
    ): List<String> =
        listOf(
            NotificationEmailHtml.paragraphHtml(
                "Bonne nouvelle : tout le monde a confirmé pour ${NotificationEmailHtml.bold(eventTitle)} " +
                    "le ${NotificationEmailHtml.bold(eventDate)}.",
            ),
            NotificationEmailHtml.paragraph(
                "L'équipe est au complet. Bravo et merci à tou·tes !",
            ),
        )

    /** Body paragraphs for PROXY_AVAILABILITY_RECORDED — details are rendered in a separate card. */
    private fun proxyAvailabilityParagraphs(
        actor: String,
        summary: ProxyChangeSummary.Availability?,
        words: EventVocabulary,
    ): List<String> =
        listOf(
            NotificationEmailHtml.paragraphHtml(
                "${NotificationEmailHtml.bold(actor)} a enregistré ta disponibilité pour ${words.thisEvent} :",
            ),
            NotificationEmailHtml.paragraph(
                "Vérifie que tout est correct ; tu peux corriger depuis HatCast si besoin.",
            ),
        )

    private fun buildProxyAvailabilityDetailsCard(summary: ProxyChangeSummary.Availability?): String {
        val changePart = summary?.let { "${it.beforeLabel} → ${it.afterLabel}" } ?: "mise à jour"
        val rolesPart = summary?.roleKeysSummary ?: "—"
        val commentPart = summary?.commentSnippet?.let { "« $it »" } ?: "—"
        val itemStyle = "margin-bottom:4px;"
        val listHtml =
            """<ul style="margin:0;padding:0 0 0 18px;font-size:14px;line-height:1.55;color:#1D1B20;">""" +
                """<li style="$itemStyle"><strong>Statut :</strong> ${NotificationEmailHtml.escape(changePart)}</li>""" +
                """<li style="$itemStyle"><strong>Rôles :</strong> ${NotificationEmailHtml.escape(rolesPart)}</li>""" +
                """<li style="$itemStyle"><strong>Commentaire :</strong> ${NotificationEmailHtml.escape(commentPart)}</li>""" +
                """</ul>"""
        return NotificationEmailHtml.detailsCardBlock("Détail de la modification", listHtml)
    }

    private fun proxyConfirmationParagraphs(
        eventTitle: String,
        eventDate: String,
        actor: String,
        roleLabel: String?,
        summary: ProxyChangeSummary.Participation?,
    ): List<String> {
        val rolePart = summary?.roleLabel ?: roleLabel.orEmpty()
        val decision = summary?.decisionLabel
        val confirmed =
            ProxyNotificationLabels.participationDecisionLabel(
                SlotParticipationStatus.CONFIRMED,
                beforeStatus = null,
            )
        val body =
            when (decision) {
                confirmed ->
                    "${NotificationEmailHtml.bold(actor)} a confirmé ta participation comme " +
                        "${NotificationEmailHtml.bold(rolePart)} pour ${NotificationEmailHtml.bold(eventTitle)} " +
                        "le ${NotificationEmailHtml.bold(eventDate)}."
                ProxyNotificationLabels.participationDecisionLabel(
                    SlotParticipationStatus.DECLINED,
                    SlotParticipationStatus.PENDING,
                ),
                ProxyNotificationLabels.participationDecisionLabel(
                    SlotParticipationStatus.DECLINED,
                    SlotParticipationStatus.CONFIRMED,
                ),
                ProxyNotificationLabels.participationDecisionLabel(
                    SlotParticipationStatus.DECLINED,
                    beforeStatus = null,
                ),
                ->
                    "${NotificationEmailHtml.bold(actor)} " +
                        "${ProxyNotificationLabels.participationProxyVerb(decision)} comme " +
                        "${NotificationEmailHtml.bold(rolePart)} pour ${NotificationEmailHtml.bold(eventTitle)} " +
                        "le ${NotificationEmailHtml.bold(eventDate)}."
                else ->
                    "${NotificationEmailHtml.bold(actor)} a remis ta participation à confirmer comme " +
                        "${NotificationEmailHtml.bold(rolePart)} pour ${NotificationEmailHtml.bold(eventTitle)} " +
                        "le ${NotificationEmailHtml.bold(eventDate)}."
            }
        return listOf(NotificationEmailHtml.paragraphHtml(body))
    }

    /** Body paragraphs for EVENT_DETAILS_CHANGED — deltas are rendered in a separate card. */
    private fun eventDetailsChangedParagraphs(words: EventVocabulary): List<String> =
        listOf(
            NotificationEmailHtml.paragraph(
                "Des informations importantes ont changé pour ${words.thisEvent}.",
            ),
            NotificationEmailHtml.paragraph(
                "Pense à vérifier que tu es toujours disponible au nouveau créneau ou au nouveau lieu.",
            ),
        )

    private fun buildEventDetailsCard(summary: EventDetailsChangeSummary?): String? {
        val lines = payloadBuilder.formattedEventDetailsDeltaLines(summary)
        if (lines.isEmpty()) return null
        val itemStyle = "margin-bottom:4px;"
        val items = lines.joinToString("") { line ->
            """<li style="$itemStyle">${NotificationEmailHtml.escape(line)}</li>"""
        }
        val listHtml = """<ul style="margin:0;padding:0 0 0 18px;font-size:14px;line-height:1.55;color:#1D1B20;">$items</ul>"""
        return NotificationEmailHtml.detailsCardBlock("Modifications", listHtml)
    }

    private fun eventArchivedParagraphs(
        eventTitle: String,
        eventDate: String,
        words: EventVocabulary,
    ): List<String> =
        listOf(
            NotificationEmailHtml.paragraphHtml(
                "${words.definiteEvent.replaceFirstChar { it.uppercase() }} ${NotificationEmailHtml.bold(eventTitle)} prévu le " +
                    "${NotificationEmailHtml.bold(eventDate)} a été archivé : il n'est plus accessible dans HatCast.",
            ),
            NotificationEmailHtml.paragraph(
                "Tu n'as rien à faire de plus ; cet email est une confirmation pour les personnes " +
                    "déjà engagées sur ${words.thisEvent}.",
            ),
        )

    private fun eventDraftCreatedParagraphs(
        eventTitle: String,
        eventDate: String,
        actor: String,
        troupeName: String,
        seasonTitle: String,
        recipientGender: MemberGender?,
        words: EventVocabulary,
    ): List<String> {
        val ready = NotificationGenderCopy.readyAdjective(recipientGender)
        return listOf(
            NotificationEmailHtml.paragraphHtml(
                "${NotificationEmailHtml.bold(actor)} vient d'ajouter un ${words.newEvent} dans " +
                    "${NotificationEmailHtml.bold(troupeName)} : ${NotificationEmailHtml.bold(seasonTitle)} :",
            ),
            NotificationEmailHtml.paragraphHtml(
                "Le ${NotificationEmailHtml.bold(eventDate)} : ${NotificationEmailHtml.bold(eventTitle)}",
            ),
            NotificationEmailHtml.paragraph(
                "Quand tu seras $ready, pense bien à le publier pour lancer la collecte des dispos.",
            ),
        )
    }

    private fun compositionSharedParagraphs(
        eventTitle: String,
        eventDate: String,
        actor: String,
        words: EventVocabulary,
    ): List<String> =
        listOf(
            NotificationEmailHtml.paragraphHtml(
                "${NotificationEmailHtml.bold(actor)} a proposé une ${words.selection} pour " +
                    "${NotificationEmailHtml.bold(eventTitle)} le ${NotificationEmailHtml.bold(eventDate)}.",
            ),
            NotificationEmailHtml.paragraph(
                "En tant qu'orga, tu peux la consulter, la commenter ou la valider selon votre processus.",
            ),
        )

    private fun slaOpenAvailabilityParagraphs(
        eventTitle: String,
        eventDate: String,
        words: EventVocabulary,
    ): List<String> =
        listOf(
            NotificationEmailHtml.paragraphHtml(
                "La date de ${NotificationEmailHtml.bold(eventTitle)} approche " +
                    "(${NotificationEmailHtml.bold(eventDate)}), mais la collecte des disponibilités " +
                    "n'est pas encore ouverte sur HatCast.",
            ),
            NotificationEmailHtml.paragraph(
                "Pense à publier ${words.definiteEvent} (ou à ouvrir la collecte) pour que le roster puisse répondre.",
            ),
        )

    private fun compositionIncompleteWeeklyParagraphs(
        eventTitle: String,
        eventDate: String,
        words: EventVocabulary,
    ): List<String> =
        listOf(
            NotificationEmailHtml.paragraphHtml(
                "Rappel hebdomadaire : il manque encore des personnes pour boucler la ${words.selection} de " +
                    "${NotificationEmailHtml.bold(eventTitle)} le ${NotificationEmailHtml.bold(eventDate)}.",
            ),
            NotificationEmailHtml.paragraph(
                "Consulte les postes vacants et relance le roster si besoin.",
            ),
        )

    private fun compositionIncompleteDailyJ7Paragraphs(
        eventTitle: String,
        eventDate: String,
        words: EventVocabulary,
    ): List<String> =
        listOf(
            NotificationEmailHtml.paragraphHtml(
                "Attention, on est à J-7 et la ${words.selection} de ${NotificationEmailHtml.bold(eventTitle)} le " +
                    "${NotificationEmailHtml.bold(eventDate)} n'est toujours pas complète.",
            ),
            NotificationEmailHtml.paragraph(
                "C'est le dernier rappel automatique avant ${words.definiteEvent} : vérifie les places à pourvoir " +
                    "et les confirmations en attente.",
            ),
        )

    private fun teamCompleteParagraphs(eventTitle: String, words: EventVocabulary): List<String> =
        listOf(
            NotificationEmailHtml.paragraphHtml(
                "Bonne nouvelle, toutes les confirmations attendues pour la ${words.shortSelection} de " +
                    "${NotificationEmailHtml.bold(eventTitle)} ont été reçues.",
            ),
        )

    /** Body paragraphs for TEAM_REGRESSED — regression reason goes to the details card. */
    private fun teamRegressedParagraphs(
        eventTitle: String,
        eventDate: String,
        words: EventVocabulary,
    ): List<String> =
        listOf(
            NotificationEmailHtml.paragraphHtml(
                "Mauvaise nouvelle, la ${words.selection} de l'équipe pour ${NotificationEmailHtml.bold(eventTitle)} le " +
                    "${NotificationEmailHtml.bold(eventDate)} est de nouveau incomplète.",
            ),
            NotificationEmailHtml.paragraph(
                "Action suggérée : rouvrir la ${words.shortSelection}, combler le trou ou relancer les personnes concernées.",
            ),
        )

    private fun buildTeamRegressedDetailsCard(reasonSummary: String?): String? {
        val reason = reasonSummary?.trim()?.takeIf { it.isNotEmpty() } ?: return null
        val listHtml =
            """<ul style="margin:0;padding:0 0 0 18px;font-size:14px;line-height:1.55;color:#1D1B20;">""" +
                """<li>${NotificationEmailHtml.escape(reason)}</li>""" +
                """</ul>"""
        return NotificationEmailHtml.detailsCardBlock("Motif", listHtml)
    }

    // ── Headline mapping ──────────────────────────────────────────────────────

    private fun headlineFor(
        intent: NotificationIntent,
        eventTitle: String,
        reminderWindow: NotificationReminderWindow?,
        words: EventVocabulary,
    ): String =
        when (intent) {
            NotificationIntent.AVAILABILITY_OPENED -> "Ta dispo pour $eventTitle ?"
            NotificationIntent.MANUAL_AVAILABILITY_ANNOUNCE -> "Ta dispo pour $eventTitle ?"
            NotificationIntent.MANUAL_AVAILABILITY_NUDGE -> "Rappel — ta dispo pour $eventTitle"
            NotificationIntent.AVAILABILITY_PENDING_REMINDER -> "Rappel — ta dispo pour $eventTitle"
            NotificationIntent.CONFIRMATION_REQUEST -> "Tu es dans la ${words.shortSelection} !"
            NotificationIntent.RECONFIRMATION_REQUEST -> "Reconfirme ta participation"
            NotificationIntent.REMOVED_FROM_COMPOSITION -> "Tu n'es plus dans la ${words.shortSelection}"
            NotificationIntent.ASSIGNEE_PRESENCE_REMINDER ->
                when (reminderWindow) {
                    NotificationReminderWindow.DAYS_7 -> "C'est dans une semaine"
                    NotificationReminderWindow.DAYS_1 -> "C'est demain !"
                    else -> "C'est bientôt !"
                }
            NotificationIntent.PROXY_AVAILABILITY_RECORDED -> "Ta dispo a été mise à jour"
            NotificationIntent.PROXY_CONFIRMATION_RECORDED -> "Ta participation a été mise à jour"
            NotificationIntent.EVENT_DETAILS_CHANGED -> "Infos modifiées pour $eventTitle"
            NotificationIntent.EVENT_ARCHIVED -> "${words.eventTitle} archivé"
            NotificationIntent.TEAM_COMPLETE_MEMBER -> "L'équipe est au complet !"
            NotificationIntent.COMPOSITION_SHARED -> "Nouvelle ${words.shortSelection} proposée"
            NotificationIntent.EVENT_DRAFT_CREATED -> "${words.newEventTitle} en brouillon"
            NotificationIntent.SLA_OPEN_AVAILABILITY -> "Ouvre la collecte des dispos"
            NotificationIntent.COMPOSITION_INCOMPLETE_WEEKLY -> "${words.shortSelectionTitle} encore incomplète"
            NotificationIntent.COMPOSITION_INCOMPLETE_DAILY_J7 -> "J-7 — ${words.shortSelection} incomplète"
            NotificationIntent.TEAM_COMPLETE -> "${words.shortSelectionTitle} bouclée"
            NotificationIntent.TEAM_REGRESSED -> "La ${words.shortSelection} n'est plus complète"
            NotificationIntent.TEAM_VALIDATED_FYI,
            NotificationIntent.POLL_INVITATION,
            NotificationIntent.POLL_MANUAL_REMINDER,
            NotificationIntent.POLL_AUTO_REMINDER,
            NotificationIntent.POLL_ALL_ANSWERED,
            NotificationIntent.POLL_CLOSED,
            NotificationIntent.ORGANIZER_SCOPE_GRANTED,
            -> eventTitle
        }

    // ── Variant mapping ───────────────────────────────────────────────────────

    private fun variantFor(intent: NotificationIntent): EmailVariant =
        when (intent) {
            NotificationIntent.TEAM_COMPLETE_MEMBER -> EmailVariant.GOOD_NEWS
            NotificationIntent.SLA_OPEN_AVAILABILITY,
            NotificationIntent.COMPOSITION_INCOMPLETE_WEEKLY,
            NotificationIntent.COMPOSITION_INCOMPLETE_DAILY_J7,
            NotificationIntent.TEAM_COMPLETE,
            NotificationIntent.TEAM_REGRESSED,
            NotificationIntent.EVENT_DRAFT_CREATED,
            NotificationIntent.COMPOSITION_SHARED,
            -> EmailVariant.ORGA_ALERT
            else -> EmailVariant.ACTION
        }

    // ── Horizon badge ─────────────────────────────────────────────────────────

    private fun horizonBadgeFor(reminderWindow: NotificationReminderWindow?): String? =
        when (reminderWindow) {
            NotificationReminderWindow.DAYS_7 -> "J-7"
            NotificationReminderWindow.DAYS_1 -> "J-1"
            else -> null
        }

    // ── Category label ────────────────────────────────────────────────────────

    private fun preferenceCategoryLabel(category: NotificationCategory, words: EventVocabulary = EventVocabulary(true)): String =
        when (category) {
            NotificationCategory.POLL_REQUEST -> "invitations et relances de sondages"
            NotificationCategory.POLL_REMINDER -> "relances automatiques de sondages"
            NotificationCategory.ORG_POLL_RESULTS -> "bilans de sondages"
            NotificationCategory.AVAILABILITY_REQUEST -> "demandes de disponibilité"
            NotificationCategory.AVAILABILITY_WEEKLY_REMINDER -> "rappels de disponibilité"
            NotificationCategory.CONFIRMATION_REQUEST -> "demandes de confirmation"
            NotificationCategory.REMINDER_7_DAYS,
            NotificationCategory.REMINDER_1_DAY,
            -> "rappels avant ${words.event}"
            NotificationCategory.EVENT_DETAILS_CHANGED,
            NotificationCategory.EVENT_ARCHIVED,
            -> "changements sur un ${words.event}"
            NotificationCategory.TEAM_CONFIRMED -> "équipe au complet"
            NotificationCategory.ORG_EVENT_DRAFT_CREATED -> "${words.newEvent}"
            NotificationCategory.ORG_DRAFT_COMPOSITION -> "compo proposée"
            NotificationCategory.ORG_SLA_OPEN_AVAILABILITY -> "ouvrir les dispos"
            NotificationCategory.ORG_COMPOSITION_INCOMPLETE -> "compo incomplète"
            NotificationCategory.ORG_TEAM_COMPLETE -> "compo bouclée"
            NotificationCategory.ORG_TEAM_REGRESSED -> "équipe plus complète"
            NotificationCategory.ORG_SCOPE_GRANTED -> "nouveau rôle orga"
            NotificationCategory.COMPOSITION_SHARED -> category.label.lowercase()
        }
}
