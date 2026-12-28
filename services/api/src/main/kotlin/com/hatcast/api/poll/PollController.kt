package com.hatcast.api.poll

import com.hatcast.api.auth.SessionUserPrincipal
import org.springframework.http.HttpStatus
import org.springframework.security.core.annotation.AuthenticationPrincipal
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.PathVariable
import org.springframework.web.bind.annotation.PostMapping
import org.springframework.web.bind.annotation.PutMapping
import org.springframework.web.bind.annotation.RequestBody
import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.ResponseStatus
import org.springframework.web.bind.annotation.RestController
import java.util.UUID

@RestController
@RequestMapping("/v1")
class PollController(private val polls: PollService) {
    @GetMapping("/polls/targets")
    fun targets(@AuthenticationPrincipal principal: SessionUserPrincipal): List<PollTarget> =
        polls.targets(principal)

    @GetMapping("/troupes/{troupeId}/polls")
    fun list(
        @PathVariable troupeId: UUID,
        @AuthenticationPrincipal principal: SessionUserPrincipal,
    ): PollList = polls.list(troupeId, principal)

    @PostMapping("/troupes/{troupeId}/polls")
    @ResponseStatus(HttpStatus.CREATED)
    fun create(
        @PathVariable troupeId: UUID,
        @AuthenticationPrincipal principal: SessionUserPrincipal,
        @RequestBody body: CreatePollRequest,
    ): PollDetail = polls.create(troupeId, principal, body)

    @GetMapping("/troupes/{troupeId}/polls/{pollId}")
    fun get(
        @PathVariable troupeId: UUID,
        @PathVariable pollId: UUID,
        @AuthenticationPrincipal principal: SessionUserPrincipal,
    ): PollDetail = polls.get(troupeId, pollId, principal)

    @PutMapping("/troupes/{troupeId}/polls/{pollId}")
    fun update(
        @PathVariable troupeId: UUID,
        @PathVariable pollId: UUID,
        @AuthenticationPrincipal principal: SessionUserPrincipal,
        @RequestBody body: UpdatePollRequest,
    ): PollDetail = polls.update(troupeId, pollId, principal, body)

    @PostMapping("/troupes/{troupeId}/polls/{pollId}/reopen")
    fun reopen(
        @PathVariable troupeId: UUID,
        @PathVariable pollId: UUID,
        @AuthenticationPrincipal principal: SessionUserPrincipal,
        @RequestBody body: ReopenPollRequest,
    ): PollDetail = polls.reopen(troupeId, pollId, principal, body)

    @PutMapping("/troupes/{troupeId}/polls/{pollId}/response")
    fun respond(
        @PathVariable troupeId: UUID,
        @PathVariable pollId: UUID,
        @AuthenticationPrincipal principal: SessionUserPrincipal,
        @RequestBody body: PollResponseRequest,
    ): PollDetail = polls.respond(troupeId, pollId, principal, body)

    @PostMapping("/troupes/{troupeId}/polls/{pollId}/remind")
    fun remind(
        @PathVariable troupeId: UUID,
        @PathVariable pollId: UUID,
        @AuthenticationPrincipal principal: SessionUserPrincipal,
        @RequestBody body: ClosePollRequest,
    ): PollReminderResult = polls.remind(troupeId, pollId, principal, body.revision)

    @PostMapping("/troupes/{troupeId}/polls/{pollId}/close")
    fun close(
        @PathVariable troupeId: UUID,
        @PathVariable pollId: UUID,
        @AuthenticationPrincipal principal: SessionUserPrincipal,
        @RequestBody(required = false) body: ClosePollRequest?,
    ): PollDetail = polls.close(troupeId, pollId, principal, body?.revision)
}
