package com.hatcast.api.agenda

import com.hatcast.api.auth.SessionUserPrincipal
import com.hatcast.api.agenda.dto.UserAgendaResponse
import com.hatcast.api.poll.PollService
import org.springframework.http.HttpStatus
import org.springframework.transaction.annotation.Transactional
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
  @Transactional(readOnly = true)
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
    val pollData = if (page == 0) {
      val from = fromDate?.atStartOfDay(AgendaTimeBoundary.ZONE)?.toInstant()
        ?: AgendaTimeBoundary.startOfTodayInclusive()
      val until = toDate?.plusDays(1)?.atStartOfDay(AgendaTimeBoundary.ZONE)?.toInstant()
      polls.agendaPolls(principal, troupeId, from, until, seasonId == null)
    } else null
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
      pollGroupIds = pollData?.groups.orEmpty().map { it.id }.toSet(),
      hasDatedPolls = pollData?.hasDatedPolls == true,
    )
    return if (pollData == null) agenda else
      agenda.copy(pollGroups = pollData.groups, pollDeadlines = pollData.deadlines)
  }
}
