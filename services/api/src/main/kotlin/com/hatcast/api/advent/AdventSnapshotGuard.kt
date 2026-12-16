package com.hatcast.api.advent

import jakarta.annotation.PostConstruct
import org.springframework.context.annotation.Profile
import org.springframework.core.env.Environment
import org.springframework.stereotype.Component
import javax.sql.DataSource

/** A snapshot recipe must never connect to a remote database or send real notifications. */
@Component
@Profile("snapshot")
class AdventSnapshotGuard(private val environment: Environment, private val dataSource: DataSource) {
    @PostConstruct
    fun validate() {
        check(environment.activeProfiles.toSet() == setOf("dev", "snapshot"))
        check(environment.getProperty("K_SERVICE") == null)
        check(dataSource.connection.use { it.metaData.url } == "jdbc:postgresql://127.0.0.1:25438/postgres")
        check(!environment.getProperty("hatcast.notification.email.enabled", Boolean::class.java, false))
        check(environment.getProperty("hatcast.web-push.vapid-private-key", "").isBlank())
        check(environment.getProperty("CLOUDFLARE_EMAIL_SENDING_API_TOKEN", "").isBlank())
        check(environment.getProperty("hatcast.avatar.storage", "local") == "local")
    }
}
