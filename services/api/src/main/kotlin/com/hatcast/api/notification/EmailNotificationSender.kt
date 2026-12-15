package com.hatcast.api.notification

import org.slf4j.LoggerFactory
import org.springframework.beans.factory.ObjectProvider
import org.springframework.mail.javamail.JavaMailSender
import org.springframework.mail.javamail.MimeMessageHelper
import org.springframework.stereotype.Component
import org.springframework.context.annotation.Profile
import java.util.UUID

@Component
@Profile("!e2e")
open class EmailNotificationSender(
    private val emailProperties: NotificationEmailProperties,
    private val cloudflareEmailClient: CloudflareEmailSendingClient,
    private val mailSenderProvider: ObjectProvider<JavaMailSender>,
) {
    private val log = LoggerFactory.getLogger(javaClass)

    open fun sendEmail(
        userId: UUID?,
        email: String,
        subject: String,
        htmlBody: String,
        intent: NotificationIntent,
        eventId: UUID?,
    ): NotificationDeliveryResult = deliver(userId, email, subject, htmlBody, intent.name, eventId)

    // Explicit offline recipe only. Never consult provider credentials or the configured relay.
    fun captureInvitation(email: String, subject: String, html: String, port: Int): NotificationDeliveryResult {
        val sink = org.springframework.mail.javamail.JavaMailSenderImpl().apply {
            host = "127.0.0.1"
            this.port = port
        }
        return sendViaSmtp(null, email, subject, html, "INVITATION", null, sink)
    }

    open fun sendInvitation(userId: UUID?, email: String, subject: String, html: String) =
        deliver(userId, email, subject, html, "INVITATION", null)

    private fun deliver(
        userId: UUID?, email: String, subject: String, htmlBody: String, intent: String, eventId: UUID?,
    ): NotificationDeliveryResult {
        if (!emailProperties.enabled) {
            log.warn(
                "notification_email_skipped reason=email_disabled intent={} userId={} eventId={}",
                intent,
                userId,
                eventId,
            )
            return NotificationDeliveryResult(
                channel = NotificationChannel.EMAIL,
                status = NotificationDeliveryStatus.SKIPPED,
                errorMessage = "email_disabled",
            )
        }

        if (cloudflareEmailClient.isAvailable()) {
            return sendViaCloudflare(userId, email, subject, htmlBody, intent, eventId)
        }

        val mailSender = mailSenderProvider.getIfAvailable()
        if (mailSender == null) {
            log.warn(
                "notification_email_skipped reason=mail_not_configured intent={} userId={} eventId={}",
                intent,
                userId,
                eventId,
            )
            return NotificationDeliveryResult(
                channel = NotificationChannel.EMAIL,
                status = NotificationDeliveryStatus.SKIPPED,
                errorMessage = "mail_not_configured",
            )
        }

        return sendViaSmtp(userId, email, subject, htmlBody, intent, eventId, mailSender)
    }

    private fun sendViaCloudflare(
        userId: UUID?,
        email: String,
        subject: String,
        htmlBody: String,
        intent: String,
        eventId: UUID?,
    ): NotificationDeliveryResult {
        val outcome =
            cloudflareEmailClient.send(
                to = email,
                fromHeader = emailProperties.from,
                subject = subject,
                htmlBody = htmlBody,
            )
        return if (outcome.sent) {
            NotificationDeliveryResult(channel = NotificationChannel.EMAIL, status = NotificationDeliveryStatus.SENT)
        } else {
            log.warn(
                "notification_email_failed intent={} userId={} eventId={} channel=EMAIL provider=cloudflare error={}",
                intent,
                userId,
                eventId,
                outcome.errorMessage,
            )
            NotificationDeliveryResult(
                channel = NotificationChannel.EMAIL,
                status = NotificationDeliveryStatus.FAILED,
                errorMessage = outcome.errorMessage,
            )
        }
    }

    private fun sendViaSmtp(
        userId: UUID?,
        email: String,
        subject: String,
        htmlBody: String,
        intent: String,
        eventId: UUID?,
        mailSender: JavaMailSender,
    ): NotificationDeliveryResult =
        try {
            val message = mailSender.createMimeMessage()
            val helper = MimeMessageHelper(message, Charsets.UTF_8.name())
            helper.setFrom(emailProperties.from)
            helper.setTo(email)
            helper.setSubject(subject)
            helper.setText(htmlBody, true)
            mailSender.send(message)
            NotificationDeliveryResult(channel = NotificationChannel.EMAIL, status = NotificationDeliveryStatus.SENT)
        } catch (ex: Exception) {
            val error = ex.javaClass.simpleName + ": " + (ex.message ?: "unknown")
            log.warn(
                "notification_email_failed intent={} userId={} eventId={} channel=EMAIL provider=smtp error={}",
                intent,
                userId,
                eventId,
                error,
            )
            NotificationDeliveryResult(
                channel = NotificationChannel.EMAIL,
                status = NotificationDeliveryStatus.FAILED,
                errorMessage = error,
            )
        }
}
