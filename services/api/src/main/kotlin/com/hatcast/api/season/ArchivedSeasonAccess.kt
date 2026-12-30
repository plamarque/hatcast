package com.hatcast.api.season

import jakarta.servlet.http.HttpServletRequest
import jakarta.servlet.http.HttpServletResponse
import org.springframework.context.annotation.Configuration
import org.springframework.http.HttpStatus
import org.springframework.web.server.ResponseStatusException
import org.springframework.web.servlet.HandlerInterceptor
import org.springframework.web.servlet.HandlerMapping
import org.springframework.web.servlet.config.annotation.InterceptorRegistry
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer
import java.util.UUID

/** Ordinary season routes include write operations and delegated event access. Archives have their own admin routes. */
@Configuration
class ArchivedSeasonAccess(private val seasons: SeasonRepository) : WebMvcConfigurer, HandlerInterceptor {
    override fun addInterceptors(registry: InterceptorRegistry) {
        registry.addInterceptor(this)
            .addPathPatterns("/v1/seasons/**")
            .excludePathPatterns("/v1/seasons/*/actions/reactivate", "/v1/seasons/*/actions/activate")
    }

    override fun preHandle(request: HttpServletRequest, response: HttpServletResponse, handler: Any): Boolean {
        val variables = request.getAttribute(HandlerMapping.URI_TEMPLATE_VARIABLES_ATTRIBUTE) as? Map<*, *>
        val rawId = variables?.get("seasonId") as? String ?: return true
        val id = runCatching { UUID.fromString(rawId) }.getOrNull() ?: return true
        if (seasons.existsByIdAndArchivedTrue(id)) {
            throw ResponseStatusException(HttpStatus.NOT_FOUND, "Saison inconnue")
        }
        return true
    }
}
