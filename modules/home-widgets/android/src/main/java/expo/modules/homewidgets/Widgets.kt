package expo.modules.homewidgets

import android.widget.RemoteViews

/** Para gastar hoje. */
class TodayWidget : PaoDuroWidget() {
  override val kind = "today"
  override fun route(scope: WidgetScope) = "dashboard"

  override fun content(scope: WidgetScope): RemoteViews {
    val section = scope.section("today")
    return scope.numberContent(
      title = section?.text("title") ?: scope.label(R.string.pd_widget_today),
      value = section?.text("value") ?: "—",
      valueColor = scope.palette.accent(section?.text("color"), scope.palette.muted),
      caption = section?.text("caption") ?: scope.label(R.string.pd_widget_stale)
    )
  }
}

/** Próximas contas: mostra quantas couberem na altura escolhida. */
class BillsWidget : PaoDuroWidget() {
  override val kind = "bills"
  override fun route(scope: WidgetScope) = "calendar"

  override fun content(scope: WidgetScope): RemoteViews {
    val section = scope.section("bills")
    return scope.listContent(
      title = scope.label(R.string.pd_widget_bills),
      headline = null,
      rows = scope.chosenItems(section).map { scope.rowOf(it) },
      empty = section?.text("empty") ?: scope.label(R.string.pd_widget_stale)
    )
  }
}

/** Orçamento da casa. */
class HouseWidget : PaoDuroWidget() {
  override val kind = "house"
  override fun route(scope: WidgetScope) = scope.section("house")?.text("url") ?: "dashboard"

  override fun content(scope: WidgetScope): RemoteViews {
    val section = scope.section("house")
    return scope.numberContent(
      title = scope.label(R.string.pd_widget_house),
      value = section?.text("value") ?: "—",
      valueColor = scope.palette.text,
      caption = section?.text("caption") ?: scope.label(R.string.pd_widget_stale),
      progress = if (section == null || section.isNull("progress")) null else section.optInt("progress"),
      progressColor = scope.palette.accent(section?.text("color"), scope.palette.text)
    )
  }
}
