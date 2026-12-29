package expo.modules.homewidgets

import android.content.res.ColorStateList
import android.os.Build
import android.widget.RemoteViews
import org.json.JSONObject

/** Uma linha de lista: nome, detalhe, valor e, se fizer sentido, uma barra. */
class WidgetRow(
  val title: String,
  val value: String,
  val valueColor: Int? = null,
  val caption: String? = null,
  val captionColor: Int? = null,
  val dot: Int? = null,
  val progress: Int? = null,
  val progressColor: Int? = null,
  val route: String? = null
)

private const val PAD_H = 14f
/** Abaixo disso não cabem nome e valor lado a lado */
private const val NARROW = 150f
private const val ONE_LINE = 15.5f
private const val CAPTION_LINE = 13f

private fun WidgetScope.bar(views: RemoteViews, id: Int, progress: Int?, color: Int) {
  val visible = progress != null && !hidesBars
  views.show(id, visible)
  if (!visible) return
  views.setProgressBar(id, 100, progress!!.coerceIn(0, 100), false)
  if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
    views.setColorStateList(id, "setProgressTintList", ColorStateList.valueOf(color))
    views.setColorStateList(id, "setProgressBackgroundTintList", ColorStateList.valueOf(palette.track))
  }
}

/** Com o olho no canto, o que está no topo para antes dele (um botão precisa de mais folga que um texto). */
internal fun WidgetScope.leaveRoomForEye(views: RemoteViews, id: Int, bottomDp: Float = 0f, eyeDp: Float = 24f) {
  val density = context.resources.displayMetrics.density
  views.setViewPadding(id, 0, 0, if (showsEye) (eyeDp * density).toInt() else 0, (bottomDp * density).toInt())
}

/** Números lado a lado (Ganhou, Gastou, Saldo), cada um com o seu rótulo. */
fun WidgetScope.addStats(views: RemoteViews, stats: List<WidgetRow>) {
  views.removeAllViews(R.id.pd_stats)
  val each = (width - 2 * PAD_H) / stats.size - 10f
  // Todos do mesmo tamanho: o do valor mais comprido
  val size = stats.minOf { fit(money(it.value), if (height >= 130f) 15f else 13f, 9f, each) }
  for (stat in stats) {
    val cell = RemoteViews(context.packageName, R.layout.pd_widget_stat)
    cell.text(R.id.pd_stat_label, stat.title, palette.muted, sp(11f))
    cell.text(R.id.pd_stat_value, money(stat.value), stat.valueColor ?: palette.text, size)
    views.addView(R.id.pd_stats, cell)
  }
}

/**
 * Um número em destaque: título, valor, barra e legenda. O que não couber na altura sai.
 * `stats` toma o lugar da legenda quando há largura e altura para eles.
 */
fun WidgetScope.numberContent(
  title: String,
  value: String,
  valueColor: Int,
  caption: String,
  progress: Int? = null,
  progressColor: Int = valueColor,
  stats: List<WidgetRow> = emptyList()
): RemoteViews {
  val views = RemoteViews(context.packageName, R.layout.pd_widget_number)
  val shown = money(value)
  val tall = height >= 130f
  val narrow = width < 100f
  val valueSize = fit(shown, if (tall) 32f else 22f, 11f, width - 2 * (if (narrow) 8f else PAD_H) - 2f)
  views.text(R.id.pd_title, title, palette.muted, sp(if (tall) 14f else 12f))
  views.text(R.id.pd_value, shown, valueColor, valueSize)
  views.text(R.id.pd_caption, money(caption), palette.muted, fit(money(caption), if (tall) 13f else 11f, 9.5f, width - 2 * PAD_H))
  views.show(R.id.pd_title, height >= 44f * textGrowth)
  val withStats = stats.isNotEmpty() && width >= 180f && height >= 90f * textGrowth
  views.show(R.id.pd_stats, withStats)
  if (withStats) addStats(views, stats)
  views.show(R.id.pd_caption, !withStats && height >= 66f * textGrowth && !narrow)
  bar(views, R.id.pd_bar, if (height >= (if (withStats) 110f else 80f) * textGrowth) progress else null, progressColor)
  leaveRoomForEye(views, R.id.pd_title)
  return views
}

/**
 * Lista que cresce com o widget: calcula quantas linhas cabem na altura e usa duas colunas quando
 * é larga e baixa. O que ficou de fora aparece como "mais N" no título.
 */
fun WidgetScope.listContent(title: String, headline: String?, rows: List<WidgetRow>, empty: String): RemoteViews {
  val views = RemoteViews(context.packageName, R.layout.pd_widget_list)
  views.removeAllViews(R.id.pd_rows)
  views.removeAllViews(R.id.pd_rows2)

  val narrow = width < NARROW
  val hasCaption = !narrow && rows.any { it.caption != null }
  val hasBar = !hidesBars && rows.any { it.progress != null }
  val lines = if (narrow) ONE_LINE + CAPTION_LINE + 2f else ONE_LINE + (if (hasCaption) CAPTION_LINE else 0f)
  // Uma linha só pede um respiro maior entre os itens
  val rowPadding = if (hasCaption || narrow) 6f else 10f
  val rowHeight = lines * textGrowth + rowPadding + (if (hasBar) 7f else 0f)
  val headerHeight = 22f * textGrowth
  val padding = 20f

  // Estreito, o título só entra depois de duas linhas
  val withHeader = height - padding - headerHeight >= rowHeight * (if (narrow) 3 else 1)
  val room = height - padding - (if (withHeader) headerHeight else 0f)
  val perColumn = (room / rowHeight).toInt().coerceAtLeast(1)
  val twoColumns = width >= 330f && rows.size > perColumn
  val columns = if (twoColumns) 2 else 1
  // Coluna estreita: o espaço da bolinha vale mais para o nome
  val hasDot = (width - 2 * PAD_H) / columns >= 180f
  val shown = minOf(rows.size, perColumn * columns)
  val left = rows.size - shown

  views.show(R.id.pd_header, withHeader)
  views.text(
    R.id.pd_title,
    if (left > 0 && !narrow) context.getString(R.string.pd_widget_more, title, left) else title,
    palette.muted,
    sp(12f)
  )
  views.show(R.id.pd_headline, headline != null && !narrow)
  if (headline != null) views.text(R.id.pd_headline, money(headline), palette.text, sp(14f))
  leaveRoomForEye(views, R.id.pd_header, 4f)

  views.show(R.id.pd_rows2, twoColumns)
  for (index in 0 until shown) {
    val column = if (index < perColumn) R.id.pd_rows else R.id.pd_rows2
    views.addView(column, row(rows[index], narrow, hasCaption, hasBar, hasDot))
  }
  views.show(R.id.pd_empty, rows.isEmpty())
  if (rows.isEmpty()) views.text(R.id.pd_empty, empty, palette.muted, sp(12f))
  return views
}

internal fun WidgetScope.row(row: WidgetRow, narrow: Boolean, hasCaption: Boolean, hasBar: Boolean, hasDot: Boolean = true): RemoteViews {
  val views = RemoteViews(context.packageName, if (narrow) R.layout.pd_widget_row_narrow else R.layout.pd_widget_row)
  val value = money(row.value)
  if (narrow) {
    views.text(R.id.pd_row_title, row.title, palette.muted, sp(11f))
    views.text(R.id.pd_row_value, value, row.valueColor ?: palette.text, fit(value, 15f, 10f, width - 2 * PAD_H))
  } else {
    val space = if (hasCaption) 3f else 5f
    val px = (space * context.resources.displayMetrics.density).toInt()
    views.setViewPadding(R.id.pd_row, 0, px, 0, px)
    views.text(R.id.pd_row_title, row.title, palette.text, sp(13f))
    views.text(R.id.pd_row_value, value, row.valueColor ?: palette.text, sp(13f))
    views.show(R.id.pd_row_caption, row.caption != null)
    if (row.caption != null) views.text(R.id.pd_row_caption, money(row.caption), row.captionColor ?: palette.muted, sp(11f))
    val dot = row.dot.takeIf { hasDot }
    views.show(R.id.pd_row_dot, dot != null)
    dot?.let { views.tint(R.id.pd_row_dot, it) }
  }
  bar(views, R.id.pd_row_bar, if (hasBar) row.progress else null, row.progressColor ?: palette.text)
  row.route?.let { views.setOnClickPendingIntent(R.id.pd_row, open(it)) }
  return views
}

/** Os itens (`items`) de um bloco do retrato. */
internal fun itemsOf(section: JSONObject?): List<JSONObject> {
  val array = section?.optJSONArray("items") ?: return emptyList()
  return (0 until array.length()).mapNotNull { array.optJSONObject(it) }
}

/** Só os itens escolhidos na configuração, na ordem dela. */
fun WidgetScope.chosenItems(section: JSONObject?): List<JSONObject> {
  val all = itemsOf(section)
  if (config.items.isEmpty()) return all
  // Se tudo o que foi escolhido deixou de existir, volta a mostrar todos
  return config.items.mapNotNull { id -> all.firstOrNull { it.optString("id") == id } }.ifEmpty { all }
}

/** Lista de um bloco do retrato, com o total no topo. */
fun WidgetScope.sectionList(key: String, title: Int): RemoteViews {
  val section = section(key)
  val total = if (config.showTotal) section?.text("headline") else null
  val items = chosenItems(section).map { rowOf(it) }
  // Estreito, o título some: o total vira uma linha, depois das contas que a pessoa escolheu
  val totalRow = if (total != null && width < NARROW && items.size > 1) listOf(WidgetRow(label(R.string.pd_widget_total), total)) else emptyList()
  return listContent(
    title = label(title),
    headline = total,
    rows = if (config.items.isEmpty()) totalRow + items else items + totalRow,
    empty = section?.text("empty") ?: label(R.string.pd_widget_stale)
  )
}

fun WidgetScope.rowOf(item: JSONObject): WidgetRow = WidgetRow(
  title = item.optString("title"),
  value = item.optString("value"),
  valueColor = item.text("valueColor")?.let { palette.accent(it, palette.text) },
  caption = item.text("caption"),
  captionColor = item.text("captionColor")?.let { palette.accent(it, palette.muted) },
  dot = item.text("dot")?.let { palette.accent(it, palette.muted) },
  progress = if (item.isNull("progress")) null else item.optInt("progress"),
  progressColor = item.text("progressColor")?.let { palette.accent(it, palette.text) },
  route = item.text("url")
)
