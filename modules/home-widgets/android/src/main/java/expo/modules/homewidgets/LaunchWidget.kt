package expo.modules.homewidgets

import android.content.Context
import android.content.pm.PackageManager
import android.speech.SpeechRecognizer
import android.widget.RemoteViews

/** Lançar rápido: de um botão só (1x1) a todos os atalhos, conforme o tamanho. */
class LaunchWidget : PaoDuroWidget() {
  override val kind = "launch"
  override val hasValues = false

  private class Action(val id: String, val label: Int, val icon: Int, val route: String)

  /** Na ordem em que entram quando o widget cresce; some o que o aparelho não tem. */
  private fun actions(context: Context): List<Action> = listOfNotNull(
    Action("expense", R.string.pd_widget_expense, R.drawable.pd_widget_ic_add, "?initialClassification=despesa_variavel&focus=1"),
    Action("voice", R.string.pd_widget_voice, R.drawable.pd_widget_ic_mic, "?voice=1")
      .takeIf { SpeechRecognizer.isRecognitionAvailable(context) },
    Action("receipt", R.string.pd_widget_receipt, R.drawable.pd_widget_ic_camera, "?receipt=1")
      .takeIf { context.packageManager.hasSystemFeature(PackageManager.FEATURE_CAMERA_ANY) },
    Action("income", R.string.pd_widget_income, R.drawable.pd_widget_ic_income, "?initialClassification=receita&focus=1"),
    Action("transfer", R.string.pd_widget_transfer, R.drawable.pd_widget_ic_transfer, "?initialClassification=transferencia_interna&focus=1")
  )

  override fun mainActions(context: Context) = actions(context).map { WidgetChoice(it.id, context.getString(it.label)) }

  /** No 1x1 o widget inteiro é o botão */
  override fun route(scope: WidgetScope): String? = null

  override fun content(scope: WidgetScope): RemoteViews {
    val views = RemoteViews(scope.context.packageName, R.layout.pd_widget_launch)
    val all = actions(scope.context)
    val main = all.firstOrNull { it.id == scope.config.mainAction } ?: all.first()
    val ordered = listOf(main) + all.filter { it !== main }

    val columns = when {
      scope.width < 110f -> 1
      scope.width < 180f -> 2
      else -> 3
    }
    val rows = if (columns == 1) 1 else ((scope.height - PADDING + GAP) / (MIN_BUTTON + GAP)).toInt().coerceIn(1, 3)
    for (row in ROWS) {
      views.removeAllViews(row)
      views.show(row, false)
    }

    // Numa linha só, os botões dividem a largura; com mais altura, o principal ocupa a primeira inteira
    val lines: List<List<Action>> = if (rows == 1) {
      listOf(ordered.take(columns))
    } else {
      val rest = ordered.drop(1)
      // Nunca deixa um botão sozinho e outro espremido: reparte o que sobrou pelas linhas
      val perLine = if (rows == 2) minOf(rest.size, if (columns == 2) 2 else rest.size.coerceAtMost(4)) else 2
      listOf(listOf(main)) + rest.chunked(perLine).take(rows - 1)
    }
    val buttonHeight = (scope.height - PADDING - GAP * (lines.size - 1)) / lines.size
    lines.forEachIndexed { index, line ->
      views.show(ROWS[index], true)
      val buttonWidth = (scope.width - PADDING - GAP * (line.size - 1)) / line.size
      // A linha inteira usa o mesmo formato: nada de um botão com texto e o vizinho sem
      val labels = line.map { scope.label(it.label) }
      val beside = labels.minOf { scope.fit(it, 13f, 0f, buttonWidth - 44f) }
      val tight = labels.minOf { scope.fit(it, 13f, 0f, buttonWidth - 34f) }
      val below = labels.minOf { scope.fit(it, 11f, 0f, buttonWidth - 4f) }
      val text = when {
        beside >= 11.5f -> R.id.pd_button_beside to beside
        buttonHeight >= 52f * scope.textGrowth && below >= 9f -> R.id.pd_button_below to below
        tight >= 10f -> R.id.pd_button_beside to tight
        else -> null
      }
      line.forEach { action ->
        views.addView(ROWS[index], button(scope, action, action === main, text))
      }
    }
    return views
  }

  private fun button(scope: WidgetScope, action: Action, main: Boolean, text: Pair<Int, Float>?): RemoteViews {
    val context = scope.context
    val views = RemoteViews(context.packageName, R.layout.pd_widget_button)
    val label = context.getString(action.label)
    val foreground = if (main) context.getColor(R.color.pd_widget_on_primary) else scope.palette.text
    views.tint(R.id.pd_button_bg, if (main) context.getColor(R.color.pd_widget_primary) else scope.palette.button)
    views.setImageViewResource(R.id.pd_button_icon, action.icon)
    views.tint(R.id.pd_button_icon, if (main) foreground else scope.palette.accent("#10B981", foreground))
    for (id in intArrayOf(R.id.pd_button_beside, R.id.pd_button_below)) {
      views.show(id, id == text?.first)
      if (id == text?.first) views.text(id, label, foreground, text.second)
    }
    views.setContentDescription(R.id.pd_button, label)
    views.setOnClickPendingIntent(R.id.pd_button, scope.open(action.route))
    return views
  }

  private companion object {
    const val PADDING = 16f
    const val GAP = 8f
    const val MIN_BUTTON = 48f
    val ROWS = intArrayOf(R.id.pd_line1, R.id.pd_line2, R.id.pd_line3)
  }
}
