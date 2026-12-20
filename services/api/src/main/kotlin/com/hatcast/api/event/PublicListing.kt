package com.hatcast.api.event

import com.hatcast.api.event.dto.PublicListingDto
import com.hatcast.api.troupe.TroupeEntity
import java.time.temporal.ChronoUnit

internal object PublicListingScope {
    val showTypes = EventTypes.ALLOWED - "survey"

    fun eligibleTroupe(troupe: TroupeEntity): Boolean =
        troupe.listedInDirectory && !troupe.isDemo

    fun eligible(event: EventEntity): Boolean =
        eligibleTroupe(event.season.troupe) && event.templateType != "survey" &&
            event.templateType in event.season.troupe.eventTypeCatalog.definitions && !event.archived
}

internal fun EventEntity.publicListing(): PublicListingDto? {
    val publicTitle = publicTitle?.takeIf(String::isNotBlank) ?: return null
    val publicDescription = description?.takeIf(String::isNotBlank) ?: return null
    val publicLocation = publicLocation?.takeIf(String::isNotBlank) ?: return null
    val publicStart = publicStartsAt ?: return null
    return PublicListingDto(publicTitle, publicDescription, publicLocation, publicStart, publicEndsAt)
}

internal fun EventEntity.setPublicListing(listing: PublicListingDto?) {
    publicTitle = listing?.title?.trim()
    if (listing != null) description = listing.description.trim()
    publicLocation = listing?.location?.trim()
    publicStartsAt = listing?.startsAt?.truncatedTo(ChronoUnit.MICROS)
    publicEndsAt = listing?.endsAt?.truncatedTo(ChronoUnit.MICROS)
}
