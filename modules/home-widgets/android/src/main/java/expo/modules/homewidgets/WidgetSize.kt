package expo.modules.homewidgets

import android.appwidget.AppWidgetManager
import android.content.Context
import android.os.Build
import android.os.Bundle
import android.util.SizeF
import android.widget.RemoteViews

/**
 * Tamanhos em dp, nunca em células: cada launcher tem a sua grade (no Pixel, 1 célula em pé tem
 * 57x102dp; na Samsung é outra).
 */
object WidgetSize {
  /** O Android recusa mapas com mais de 16 tamanhos; celular usa 2 e dobrável, 4. */
  private const val MAX_SIZES = 6

  /** Desenha uma vez para cada tamanho que o launcher pode mostrar (em pé, deitado, dobrado). */
  fun build(context: Context, manager: AppWidgetManager, id: Int, options: Bundle, draw: (SizeF) -> RemoteViews): RemoteViews {
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
      val sizes = exactSizes(options).ifEmpty { listOf(portrait(options), landscape(options)).filter { it.isKnown() } }
      if (sizes.isEmpty()) return draw(initial(context, manager, id))
      val distinct = sizes.distinct().take(MAX_SIZES)
      return if (distinct.size == 1) draw(distinct[0]) else RemoteViews(distinct.associateWith(draw))
    }
    val tall = portrait(options)
    val wide = landscape(options)
    if (!tall.isKnown() || !wide.isKnown()) return draw(initial(context, manager, id))
    return RemoteViews(draw(wide), draw(tall))
  }

  /** Tamanho atual, para a prévia da tela de configuração. */
  fun current(context: Context, manager: AppWidgetManager, id: Int): SizeF {
    val options = manager.getAppWidgetOptions(id)
    val exact = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) exactSizes(options) else emptyList()
    // Em pé é o mais estreito
    return exact.minByOrNull { it.width } ?: portrait(options).takeIf { it.isKnown() } ?: initial(context, manager, id)
  }

  @Suppress("DEPRECATION")
  private fun exactSizes(options: Bundle): List<SizeF> =
    options.getParcelableArrayList<SizeF>(AppWidgetManager.OPTION_APPWIDGET_SIZES).orEmpty().filter { it.isKnown() }

  private fun portrait(options: Bundle) = SizeF(
    options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 0).toFloat(),
    options.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 0).toFloat()
  )

  private fun landscape(options: Bundle) = SizeF(
    options.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_WIDTH, 0).toFloat(),
    options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, 0).toFloat()
  )

  private fun SizeF.isKnown() = width > 0f && height > 0f

  /** Acabou de entrar na tela e o launcher ainda não disse o tamanho: usa o padrão do widget. */
  private fun initial(context: Context, manager: AppWidgetManager, id: Int): SizeF {
    val density = context.resources.displayMetrics.density
    val info = manager.getAppWidgetInfo(id) ?: return SizeF(250f, 110f)
    return SizeF(info.minWidth / density, info.minHeight / density)
  }
}
