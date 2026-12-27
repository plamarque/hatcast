package com.hatcast.api.calendar

import org.springframework.context.annotation.Bean
import org.springframework.context.annotation.Configuration
import org.springframework.http.client.JdkClientHttpRequestFactory
import org.springframework.web.client.RestClient
import java.net.http.HttpClient
import java.time.Duration

@Configuration
class GoogleCalendarHttpConfig {
    @Bean("calendarRestClient")
    fun calendarRestClient(builder: RestClient.Builder): RestClient {
        val http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(3)).build()
        val factory = JdkClientHttpRequestFactory(http)
        factory.setReadTimeout(Duration.ofSeconds(8))
        return builder.requestFactory(factory).build()
    }
}
