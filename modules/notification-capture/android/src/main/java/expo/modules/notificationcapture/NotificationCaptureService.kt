package expo.modules.notificationcapture

import android.app.Notification
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification

/**
 * Serviço fino: filtra por allowlist, descarta resumos de grupo e repetições
 * imediatas e grava no buffer. Todo o parse fica no TypeScript (testado no Jest).
 */
class NotificationCaptureService : NotificationListenerService() {
  override fun onNotificationPosted(sbn: StatusBarNotification?) {
    sbn ?: return
    try {
      capture(sbn)
    } catch (_: Exception) {
      // Nunca derrubar o serviço por uma notificação malformada.
    }
  }

  private fun capture(sbn: StatusBarNotification) {
    val notification = sbn.notification ?: return
    if (notification.flags and Notification.FLAG_GROUP_SUMMARY != 0) return
    if (sbn.packageName !in CaptureBuffer.allowedPackages(this)) return

    val extras = notification.extras ?: return
    val title = extras.getCharSequence(Notification.EXTRA_TITLE)?.toString()?.trim().orEmpty()
    val text = (extras.getCharSequence(Notification.EXTRA_BIG_TEXT)
      ?: extras.getCharSequence(Notification.EXTRA_TEXT))?.toString()?.trim().orEmpty()
    if (text.isEmpty() && title.isEmpty()) return

    // Camada 1 de dedup: a mesma notificação atualizada (mesma chave e texto) numa janela curta.
    if (isRecentRepeat("${sbn.key}|$title|$text", sbn.postTime)) return

    CaptureBuffer.append(this, sbn.packageName, title, text, sbn.postTime)
    listener?.invoke()
  }

  companion object {
    private const val REPEAT_WINDOW_MS = 60_000L
    private val recent = LinkedHashMap<String, Long>()

    /** Avisado a cada captura enquanto o JS está ouvindo (app aberto). */
    @Volatile
    internal var listener: (() -> Unit)? = null

    @Synchronized
    private fun isRecentRepeat(signature: String, postedAt: Long): Boolean {
      val iterator = recent.entries.iterator()
      while (iterator.hasNext()) {
        if (postedAt - iterator.next().value > REPEAT_WINDOW_MS) iterator.remove()
      }
      val last = recent[signature]
      recent[signature] = postedAt
      return last != null && postedAt - last <= REPEAT_WINDOW_MS
    }
  }
}
