package com.hatcast.api.advent

import org.junit.jupiter.api.Assertions.assertDoesNotThrow
import org.junit.jupiter.api.Assertions.assertThrows
import org.junit.jupiter.api.Test
import org.mockito.kotlin.mock
import org.mockito.kotlin.whenever
import org.springframework.mock.env.MockEnvironment
import java.sql.Connection
import java.sql.DatabaseMetaData
import javax.sql.DataSource

class AdventSnapshotGuardTest {
    private fun guard(url: String, emailEnabled: Boolean = false): AdventSnapshotGuard {
        val metadata = mock<DatabaseMetaData>()
        val connection = mock<Connection>()
        val dataSource = mock<DataSource>()
        whenever(metadata.url).thenReturn(url)
        whenever(connection.metaData).thenReturn(metadata)
        whenever(dataSource.connection).thenReturn(connection)
        val env = MockEnvironment().withProperty("hatcast.notification.email.enabled", emailEnabled.toString())
        env.setActiveProfiles("dev", "snapshot")
        return AdventSnapshotGuard(env, dataSource)
    }

    @Test fun `accepts only the isolated local snapshot`() {
        assertDoesNotThrow { guard("jdbc:postgresql://127.0.0.1:25438/postgres").validate() }
        assertThrows(IllegalStateException::class.java) { guard("jdbc:postgresql://production.example/postgres").validate() }
        assertThrows(IllegalStateException::class.java) { guard("jdbc:postgresql://127.0.0.1:25438/postgres", true).validate() }
    }
}
