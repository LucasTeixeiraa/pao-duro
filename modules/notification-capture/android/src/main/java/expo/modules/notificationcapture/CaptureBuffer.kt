package expo.modules.notificationcapture

import android.content.Context
import org.json.JSONObject
import java.io.File

/**
 * Buffer JSONL em filesDir: o serviço grava mesmo com o app fechado e o JS
 * esvazia com drain(). Uma linha = {packageName, title, text, postedAt}.
 */
internal object CaptureBuffer {
  private const val DIR = "notification-capture"
  private const val FILE = "buffer.jsonl"
  private const val PREFS = "notification_capture"
  private const val KEY_ALLOWED = "allowed_packages"

  /** Teto do arquivo; acima disso as linhas mais antigas saem primeiro. */
  private const val MAX_BYTES = 256 * 1024L

  private val lock = Any()

  private fun file(context: Context): File =
    File(File(context.filesDir, DIR).apply { mkdirs() }, FILE)

  fun allowedPackages(context: Context): Set<String> =
    context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
      .getStringSet(KEY_ALLOWED, emptySet()) ?: emptySet()

  fun setAllowedPackages(context: Context, packages: List<String>) {
    context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
      .edit()
      .putStringSet(KEY_ALLOWED, packages.toSet())
      .apply()
  }

  fun append(context: Context, packageName: String, title: String, text: String, postedAt: Long) {
    val line = JSONObject()
      .put("packageName", packageName)
      .put("title", title)
      .put("text", text)
      .put("postedAt", postedAt)
      .toString()
    synchronized(lock) {
      val f = file(context)
      f.appendText(line + "\n")
      if (f.length() > MAX_BYTES) trim(f)
    }
  }

  /** Lê tudo e esvazia o arquivo numa só seção crítica. Linhas corrompidas são ignoradas. */
  fun drain(context: Context): List<Map<String, Any>> {
    val lines = synchronized(lock) {
      val f = file(context)
      if (!f.exists()) return emptyList()
      val content = f.readLines()
      f.delete()
      content
    }
    return lines.mapNotNull { line ->
      if (line.isBlank()) return@mapNotNull null
      try {
        val o = JSONObject(line)
        mapOf(
          "packageName" to o.getString("packageName"),
          "title" to o.optString("title", ""),
          "text" to o.optString("text", ""),
          "postedAt" to o.getLong("postedAt").toDouble()
        )
      } catch (_: Exception) {
        null
      }
    }
  }

  private fun trim(f: File) {
    val lines = f.readLines()
    var size = 0L
    val kept = ArrayDeque<String>()
    for (line in lines.asReversed()) {
      size += line.toByteArray().size + 1
      if (size > MAX_BYTES / 2) break
      kept.addFirst(line)
    }
    f.writeText(kept.joinToString(separator = "\n", postfix = if (kept.isEmpty()) "" else "\n"))
  }
}
