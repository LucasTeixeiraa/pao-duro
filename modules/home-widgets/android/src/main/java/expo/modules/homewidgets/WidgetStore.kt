package expo.modules.homewidgets

import android.content.Context
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/** Último retrato enviado pelo app, guardado só neste aparelho. */
object WidgetStore {
  private const val PREFS = "pd_widgets"
  private const val KEY = "snapshot"

  fun save(context: Context, snapshot: String) {
    context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString(KEY, snapshot).apply()
  }

  /** O retrato do dia de hoje (data local), ou null se o app nunca abriu ou ficou dias fechado. */
  fun today(context: Context): JSONObject? = try {
    val raw = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY, null)
    val day = SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date())
    raw?.let { JSONObject(it).optJSONObject("days")?.optJSONObject(day) }
  } catch (_: Exception) {
    null
  }
}
