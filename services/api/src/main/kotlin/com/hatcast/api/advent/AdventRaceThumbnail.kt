package com.hatcast.api.advent

import java.awt.RenderingHints
import java.awt.image.BufferedImage
import java.io.ByteArrayOutputStream
import java.io.IOException
import javax.imageio.ImageIO
import javax.imageio.stream.MemoryCacheImageInputStream
import kotlin.math.roundToInt

private const val THUMBNAIL_MAX_SIDE = 192
private const val SOURCE_MAX_SIDE = 8192

internal fun adventRaceThumbnail(png: ByteArray): ByteArray? = try {
    MemoryCacheImageInputStream(png.inputStream()).use { input ->
        val reader = ImageIO.getImageReaders(input).asSequence().firstOrNull() ?: return@use null
        try {
            if (!reader.formatName.equals("png", ignoreCase = true)) return@use null
            reader.setInput(input, true, true)
            val width = reader.getWidth(0)
            val height = reader.getHeight(0)
            val longestSide = maxOf(width, height)
            if (width <= 0 || height <= 0 || longestSide > SOURCE_MAX_SIDE) return@use null

            val subsampling = (longestSide / THUMBNAIL_MAX_SIDE).coerceAtLeast(1)
            val parameters = reader.defaultReadParam
            parameters.setSourceSubsampling(subsampling, subsampling, 0, 0)
            val source = reader.read(0, parameters)
            val scale = (THUMBNAIL_MAX_SIDE.toDouble() / longestSide).coerceAtMost(1.0)
            val thumbnail = BufferedImage(
                (width * scale).roundToInt().coerceAtLeast(1),
                (height * scale).roundToInt().coerceAtLeast(1),
                BufferedImage.TYPE_INT_ARGB,
            )
            val graphics = thumbnail.createGraphics()
            try {
                graphics.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BILINEAR)
                graphics.drawImage(source, 0, 0, thumbnail.width, thumbnail.height, null)
            } finally {
                graphics.dispose()
            }
            val output = ByteArrayOutputStream()
            if (ImageIO.write(thumbnail, "png", output)) output.toByteArray() else null
        } finally {
            reader.dispose()
        }
    }
} catch (_: IOException) {
    null
}
