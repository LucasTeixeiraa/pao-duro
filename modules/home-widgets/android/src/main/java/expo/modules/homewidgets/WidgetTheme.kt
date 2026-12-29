package expo.modules.homewidgets

import android.content.Context
import android.content.res.Configuration
import android.graphics.Color
import android.os.Build
import android.util.TypedValue
import android.view.View
import android.widget.RemoteViews

/** Cores de um widget, já resolvidas para o fundo escolhido. */
class WidgetPalette(
  val background: Int,
  val backgroundAlpha: Int,
  /** Desenho do contorno; null = sem */
  val border: Int?,
  val text: Int,
  val muted: Int,
  val button: Int,
  val track: Int,
  private val onLight: Boolean
) {
  /** Cor vinda do app (verde, coral, cor da conta): mais escura quando o texto é escuro, para dar contraste. */
  fun accent(hex: String?, fallback: Int): Int {
    val color = try {
      if (hex.isNullOrEmpty()) return fallback
      Color.parseColor(hex)
    } catch (_: Exception) {
      return fallback
    }
    if (!onLight) return color
    return Color.rgb((Color.red(color) * 0.6f).toInt(), (Color.green(color) * 0.6f).toInt(), (Color.blue(color) * 0.6f).toInt())
  }
}

object WidgetTheme {
  fun palette(context: Context, config: WidgetConfig): WidgetPalette {
    val alpha = if (config.background == WidgetConfig.BG_CLEAR) 0 else config.opacity * 255 / 100
    if (config.background == WidgetConfig.BG_SYSTEM && Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
      val night = context.resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK
      val dark = night == Configuration.UI_MODE_NIGHT_YES
      fun color(onDark: Int, onLight: Int) = context.getColor(if (dark) onDark else onLight)
      return WidgetPalette(
        background = color(android.R.color.system_neutral1_900, android.R.color.system_neutral1_50),
        backgroundAlpha = alpha,
        border = if (config.border) R.drawable.pd_widget_stroke_system else null,
        text = color(android.R.color.system_neutral1_50, android.R.color.system_neutral1_900),
        muted = color(android.R.color.system_neutral2_300, android.R.color.system_neutral2_600),
        button = color(android.R.color.system_neutral1_800, android.R.color.system_neutral1_100),
        track = color(android.R.color.system_neutral1_700, android.R.color.system_neutral1_200),
        onLight = !dark
      )
    }
    // Texto escuro só faz sentido quando o papel de parede aparece
    val darkText = config.darkText && alpha < 128
    return WidgetPalette(
      background = if (config.background == WidgetConfig.BG_BLACK) Color.BLACK else context.getColor(R.color.pd_widget_background),
      backgroundAlpha = alpha,
      border = if (config.border) R.drawable.pd_widget_stroke else null,
      text = context.getColor(if (darkText) R.color.pd_widget_text_dark else R.color.pd_widget_text),
      muted = context.getColor(if (darkText) R.color.pd_widget_muted_dark else R.color.pd_widget_muted),
      button = context.getColor(if (config.background == WidgetConfig.BG_BLACK) R.color.pd_widget_button_black else R.color.pd_widget_button),
      track = context.getColor(R.color.pd_widget_border),
      onLight = darkText
    )
  }
}

// ─── Atalhos para montar RemoteViews ─────────────────────────────────────────

internal fun RemoteViews.show(id: Int, visible: Boolean) = setViewVisibility(id, if (visible) View.VISIBLE else View.GONE)

internal fun RemoteViews.tint(id: Int, color: Int) = setInt(id, "setColorFilter", color)

internal fun RemoteViews.text(id: Int, text: String, color: Int, sp: Float) {
  setTextViewText(id, text)
  setTextColor(id, color)
  setTextViewTextSize(id, TypedValue.COMPLEX_UNIT_SP, sp)
}
