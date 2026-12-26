package com.hatcast.api.avatar

import com.google.cloud.storage.BlobInfo
import com.google.cloud.storage.StorageOptions
import org.springframework.boot.context.properties.EnableConfigurationProperties
import org.springframework.context.annotation.Bean
import org.springframework.context.annotation.Configuration
import org.springframework.context.annotation.Primary

@Configuration
@EnableConfigurationProperties(AvatarProperties::class)
class AvatarConfig(
    private val properties: AvatarProperties,
    private val localAvatarStorage: LocalAvatarStorage,
) {
    @Bean
    @Primary
    fun avatarStorage(): AvatarStorage {
        return when (properties.storage) {
            "local" -> localAvatarStorage
            "gcs" -> CloudAvatarStorage(properties)
            else -> error("Unsupported avatar storage")
        }
    }
}

class CloudAvatarStorage(private val properties: AvatarProperties) : AvatarStorage {
    private val storage by lazy { StorageOptions.getDefaultInstance().service }

    override fun store(key: String, bytes: ByteArray) {
        val info = BlobInfo.newBuilder(properties.bucket, key).build()
        storage.create(info, bytes)
    }

    override fun read(key: String): ByteArray? {
        val blob = storage.get(properties.bucket, key) ?: return null
        if (blob.size > properties.maxBytes) return null
        return blob.getContent(com.google.cloud.storage.Blob.BlobSourceOption.generationMatch())
    }

    override fun delete(key: String) {
        storage.delete(properties.bucket, key)
    }
}
