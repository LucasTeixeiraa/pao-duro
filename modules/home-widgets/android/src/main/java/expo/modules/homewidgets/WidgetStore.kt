package expo.modules.homewidgets

import android.content.Context
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/** O que o app mandou para hoje. Tudo já vem escrito e formatado (`widgetSnapshot.ts`). */
class WidgetSnapshot(private val day: JSONObject?, private val always: JSONObject?, val appHidesValues: Boolean) {
  /** Bloco do dia ou, para o que não depende do dia (contas, caixinhas), o bloco fixo. */
  fun section(key: String): JSONObject? = day?.optJSONObject(key) ?: always?.optJSONObject(key)
}

/** Último retrato enviado pelo app, guardado só neste aparelho. */
object WidgetStore {
  private const val PREFS = "pd_widgets"
  private const val KEY = "snapshot"

  fun save(context: Context, snapshot: String) {
    context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString(KEY, snapshot).apply()
  }

  /** O retrato de hoje (data local). O bloco do dia falta se o app nunca abriu ou ficou dias fechado. */
  fun read(context: Context): WidgetSnapshot = try {
    val raw = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY, null)
    val root = raw?.let { JSONObject(it) }
    val day = SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date())
    WidgetSnapshot(
      root?.optJSONObject("days")?.optJSONObject(day),
      root?.optJSONObject("always"),
      root?.optBoolean("privacy", false) ?: false
    )
  } catch (_: Exception) {
    WidgetSnapshot(null, null, false)
  }
}
