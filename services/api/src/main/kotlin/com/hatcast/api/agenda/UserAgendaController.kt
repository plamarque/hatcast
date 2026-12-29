package com.hatcast.api.agenda

import com.hatcast.api.auth.SessionUserPrincipal
import com.hatcast.api.agenda.dto.UserAgendaResponse
import com.hatcast.api.poll.PollService
import org.springframework.http.HttpStatus
import org.springframework.security.core.annotation.AuthenticationPrincipal
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.RequestParam
import org.springframework.web.bind.annotation.RestController
import org.springframework.web.server.ResponseStatusException
import java.util.UUID
import java.time.LocalDate

@RestController
@RequestMapping("/v1/me/agenda")
class UserAgendaController(
  private val userAgendaService: UserAgendaService,
  private val polls: PollService,
) {
  @GetMapping
  fun list(
    @AuthenticationPrincipal principal: SessionUserPrincipal,
    @RequestParam(defaultValue = "0") page: Int,
    @RequestParam(defaultValue = "50") size: Int,
    @RequestParam(defaultValue = "upcoming") scope: String,
    @RequestParam(required = false) troupeId: UUID?,
    @RequestParam(required = false) seasonId: UUID?,
    @RequestParam(required = false) fromDate: LocalDate?,
    @RequestParam(required = false) toDate: LocalDate?,
    @RequestParam(defaultValue = "false") includePreviousEvent: Boolean,
  ): UserAgendaResponse {
    val parsedScope =
      when (scope.lowercase()) {
        "upcoming" -> UserAgendaScope.UPCOMING
        "range" -> UserAgendaScope.RANGE
        else ->
          throw ResponseStatusException(
            HttpStatus.BAD_REQUEST,
            "scope doit être upcoming ou range",
          )
      }
    val groups = if (page == 0) polls.memberGroups(principal) else emptyList()
    val agenda = userAgendaService.list(
      principal = principal,
      page = page,
      size = size,
      scope = parsedScope,
      troupeId = troupeId,
      seasonId = seasonId,
      fromDate = fromDate,
      toDate = toDate,
      includePreviousEvent = includePreviousEvent,
      pollGroupIds = groups.map { it.id }.toSet(),
      hasDatedPolls = groups.isNotEmpty() && polls.hasDatedPolls(principal),
    )
    if (page != 0) return agenda
    val from = fromDate?.atStartOfDay(AgendaTimeBoundary.ZONE)?.toInstant()
      ?: AgendaTimeBoundary.startOfTodayInclusive()
    val until = toDate?.plusDays(1)?.atStartOfDay(AgendaTimeBoundary.ZONE)?.toInstant()
    return agenda.copy(
      pollGroups = groups,
      pollDeadlines = if (seasonId == null && groups.isNotEmpty()) polls.deadlines(principal, troupeId, from, until) else emptyList(),
    )
  }
}
