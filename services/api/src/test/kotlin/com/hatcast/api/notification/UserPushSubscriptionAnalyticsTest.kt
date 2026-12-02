package com.hatcast.api.notification

import com.hatcast.api.advent.AdventMetricsChanged
import com.hatcast.api.notification.dto.PushSubscriptionKeysDto
import com.hatcast.api.notification.dto.RegisterPushSubscriptionRequest
import com.hatcast.api.user.UserEntity
import com.hatcast.api.user.UserRepository
import org.junit.jupiter.api.Test
import org.mockito.kotlin.*
import org.springframework.context.ApplicationEventPublisher
import org.springframework.jdbc.core.JdbcTemplate
import java.util.Optional

class UserPushSubscriptionAnalyticsTest {
    private val users: UserRepository = mock()
    private val subscriptions: UserPushSubscriptionRepository = mock()
    private val devices: AdventReminderDeviceRepository = mock()
    private val jdbc: JdbcTemplate = mock()
    private val analytics: ApplicationEventPublisher = mock()
    private val service = UserPushSubscriptionService(users, subscriptions, devices, jdbc, analytics)
    private val user = UserEntity()
    private val body = RegisterPushSubscriptionRequest("https://push.example.test/device", PushSubscriptionKeysDto("key", "auth"))

    @Test fun `real device registration publishes one change but test registration does not`() {
        whenever(users.findById(user.id)).thenReturn(Optional.of(user))
        service.registerAdventDevice(user.id, body, null)
        verify(analytics, times(1)).publishEvent(any<AdventMetricsChanged>())
        service.registerTestAdventDevice(user.id, body, null)
        verify(analytics, times(1)).publishEvent(any<AdventMetricsChanged>())
    }

    @Test fun `moving a general subscription removes old Advent device and publishes change`() {
        val oldUser = UserEntity()
        val oldDevice = AdventReminderDeviceEntity(user = oldUser, endpoint = body.endpoint, p256dhKey = "key", authKey = "auth")
        whenever(users.findById(user.id)).thenReturn(Optional.of(user))
        whenever(devices.findByEndpoint(body.endpoint)).thenReturn(oldDevice)
        whenever(subscriptions.saveAndFlush(any<UserPushSubscriptionEntity>())).thenAnswer { it.arguments[0] }
        service.registerSubscription(user.id, body, null)
        verify(devices).delete(oldDevice)
        verify(analytics).publishEvent(any<AdventMetricsChanged>())
    }

    @Test fun `failed registration does not publish change`() {
        whenever(users.findById(user.id)).thenReturn(Optional.of(user))
        whenever(devices.saveAndFlush(any<AdventReminderDeviceEntity>())).thenThrow(IllegalStateException("fixture"))
        org.junit.jupiter.api.Assertions.assertThrows(IllegalStateException::class.java) { service.registerAdventDevice(user.id, body, null) }
        verifyNoInteractions(analytics)
    }
}
