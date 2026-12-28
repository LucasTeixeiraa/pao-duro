package expo.modules.homewidgets

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.res.ColorStateList
import android.content.res.Configuration
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.speech.SpeechRecognizer
import android.view.View
import android.widget.RemoteViews
import org.json.JSONObject

/** Base dos widgets: lê o retrato do dia e abre o app na tela certa. */
abstract class PaoDuroWidget : AppWidgetProvider() {
  /** `day` é null enquanto o app não mandou nada para hoje. */
  abstract fun render(context: Context, day: JSONObject?, options: Bundle): RemoteViews

  override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
    val day = WidgetStore.today(context)
    for (id in ids) manager.updateAppWidget(id, render(context, day, manager.getAppWidgetOptions(id)))
  }

  override fun onAppWidgetOptionsChanged(context: Context, manager: AppWidgetManager, id: Int, options: Bundle) {
    manager.updateAppWidget(id, render(context, WidgetStore.today(context), options))
  }

  /** Abre uma rota do app, como os atalhos do ícone. */
  protected fun open(context: Context, route: String): PendingIntent {
    val intent = Intent(Intent.ACTION_VIEW, Uri.parse("budgetcontrol:///$route"))
      .setPackage(context.packageName)
      .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    return PendingIntent.getActivity(
      context, route.hashCode(), intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )
  }

  protected fun color(section: JSONObject, fallback: Int): Int = try {
    Color.parseColor(section.getString("color"))
  } catch (_: Exception) {
    fallback
  }

  companion object {
    val KINDS: Map<String, Class<out PaoDuroWidget>> = mapOf(
      "today" to TodayWidget::class.java,
      "launch" to LaunchWidget::class.java,
      "bills" to BillsWidget::class.java,
      "house" to HouseWidget::class.java
    )

    fun refreshAll(context: Context) {
      val manager = AppWidgetManager.getInstance(context)
      for (widget in KINDS.values) {
        val ids = manager.getAppWidgetIds(ComponentName(context, widget))
        if (ids.isEmpty()) continue
        context.sendBroadcast(
          Intent(context, widget)
            .setAction(AppWidgetManager.ACTION_APPWIDGET_UPDATE)
            .putExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS, ids)
        )
      }
    }
  }
}

/** Para gastar hoje. */
class TodayWidget : PaoDuroWidget() {
  override fun render(context: Context, day: JSONObject?, options: Bundle): RemoteViews {
    val views = RemoteViews(context.packageName, R.layout.pd_widget_today)
    val section = day?.optJSONObject("today")
    views.setTextViewText(R.id.pd_title, section?.optString("title") ?: context.getString(R.string.pd_widget_today))
    views.setTextViewText(R.id.pd_value, section?.optString("value") ?: "—")
    views.setTextViewText(R.id.pd_caption, section?.optString("caption") ?: context.getString(R.string.pd_widget_stale))
    val muted = context.getColor(R.color.pd_widget_muted)
    views.setTextColor(R.id.pd_value, section?.let { color(it, muted) } ?: muted)
    views.setOnClickPendingIntent(R.id.pd_root, open(context, "dashboard"))
    return views
  }
}

/** Lançar rápido: despesa, voz e cupom. */
class LaunchWidget : PaoDuroWidget() {
  override fun render(context: Context, day: JSONObject?, options: Bundle): RemoteViews {
    val views = RemoteViews(context.packageName, R.layout.pd_widget_launch)
    views.setOnClickPendingIntent(
      R.id.pd_expense, open(context, "?initialClassification=despesa_variavel&focus=1")
    )
    views.setOnClickPendingIntent(R.id.pd_voice, open(context, "?voice=1"))
    views.setOnClickPendingIntent(R.id.pd_receipt, open(context, "?receipt=1"))
    val voice = SpeechRecognizer.isRecognitionAvailable(context)
    val camera = context.packageManager.hasSystemFeature(PackageManager.FEATURE_CAMERA_ANY)
    views.setViewVisibility(R.id.pd_voice, if (voice) View.VISIBLE else View.GONE)
    views.setViewVisibility(R.id.pd_receipt, if (camera) View.VISIBLE else View.GONE)
    return views
  }
}

/** Próximas contas: mostra quantas couberem na altura escolhida. */
class BillsWidget : PaoDuroWidget() {
  override fun render(context: Context, day: JSONObject?, options: Bundle): RemoteViews {
    val views = RemoteViews(context.packageName, R.layout.pd_widget_bills)
    val section = day?.optJSONObject("bills")
    val items = section?.optJSONArray("items")
    // A altura mínima informada é a da tela deitada; em pé, vale a máxima
    val portrait = context.resources.configuration.orientation != Configuration.ORIENTATION_LANDSCAPE
    val height = options.getInt(
      if (portrait) AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT else AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, 0
    )
    val fit = if (height > 0) ((height - HEADER_DP) / ROW_DP).coerceIn(1, ROWS.size) else DEFAULT_ROWS
    val shown = minOf(fit, items?.length() ?: 0)
    val muted = context.getColor(R.color.pd_widget_muted)
    ROWS.forEachIndexed { index, row ->
      val item = if (index < shown) items?.optJSONObject(index) else null
      views.setViewVisibility(row[0], if (item == null) View.GONE else View.VISIBLE)
      if (item == null) return@forEachIndexed
      views.setTextViewText(row[1], item.optString("title"))
      views.setTextViewText(row[2], item.optString("due"))
      views.setTextColor(row[2], color(item, muted))
      views.setTextViewText(row[3], item.optString("value"))
    }
    views.setViewVisibility(R.id.pd_empty, if (shown == 0) View.VISIBLE else View.GONE)
    if (shown == 0) {
      views.setTextViewText(
        R.id.pd_empty,
        if (section == null) context.getString(R.string.pd_widget_stale) else section.optString("empty")
      )
    }
    views.setOnClickPendingIntent(R.id.pd_root, open(context, "calendar"))
    return views
  }

  private companion object {
    const val HEADER_DP = 46
    const val ROW_DP = 34
    const val DEFAULT_ROWS = 3
    val ROWS = listOf(
      intArrayOf(R.id.pd_row1, R.id.pd_name1, R.id.pd_due1, R.id.pd_value1),
      intArrayOf(R.id.pd_row2, R.id.pd_name2, R.id.pd_due2, R.id.pd_value2),
      intArrayOf(R.id.pd_row3, R.id.pd_name3, R.id.pd_due3, R.id.pd_value3),
      intArrayOf(R.id.pd_row4, R.id.pd_name4, R.id.pd_due4, R.id.pd_value4),
      intArrayOf(R.id.pd_row5, R.id.pd_name5, R.id.pd_due5, R.id.pd_value5)
    )
  }
}

/** Orçamento da casa. */
class HouseWidget : PaoDuroWidget() {
  override fun render(context: Context, day: JSONObject?, options: Bundle): RemoteViews {
    val views = RemoteViews(context.packageName, R.layout.pd_widget_house)
    val section = day?.optJSONObject("house")
    views.setTextViewText(R.id.pd_title, context.getString(R.string.pd_widget_house))
    views.setTextViewText(R.id.pd_value, section?.optString("value") ?: "—")
    views.setTextViewText(R.id.pd_caption, section?.optString("caption") ?: context.getString(R.string.pd_widget_stale))
    val hasBar = section != null && !section.isNull("progress")
    views.setViewVisibility(R.id.pd_bar, if (hasBar) View.VISIBLE else View.GONE)
    if (section != null && hasBar) {
      views.setProgressBar(R.id.pd_bar, 100, section.optInt("progress"), false)
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
        val tint = ColorStateList.valueOf(color(section, context.getColor(R.color.pd_widget_primary)))
        views.setColorStateList(R.id.pd_bar, "setProgressTintList", tint)
      }
    }
    views.setOnClickPendingIntent(R.id.pd_root, open(context, section?.optString("url") ?: "dashboard"))
    return views
  }
}
