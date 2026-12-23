package com.hatcast.api.inbox

import com.hatcast.api.auth.SessionUserPrincipal
import com.hatcast.api.inbox.dto.MeInboxResponse
import com.hatcast.api.poll.PollService
import org.springframework.security.core.annotation.AuthenticationPrincipal
import org.springframework.web.bind.annotation.GetMapping
import org.springframework.web.bind.annotation.RequestMapping
import org.springframework.web.bind.annotation.RestController

@RestController
@RequestMapping("/v1/me/inbox")
class MeInboxController(
  private val meInboxService: MeInboxService,
  private val polls: PollService,
) {
  @GetMapping
  fun getInbox(
    @AuthenticationPrincipal principal: SessionUserPrincipal,
  ): MeInboxResponse = meInboxService.getInbox(principal).copy(
    pollActions = polls.pending(principal),
    hasPollMembership = polls.memberGroups(principal).isNotEmpty(),
  )
}
