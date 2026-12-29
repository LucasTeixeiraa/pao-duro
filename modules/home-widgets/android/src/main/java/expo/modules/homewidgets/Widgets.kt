package expo.modules.homewidgets

import android.content.Context
import android.widget.RemoteViews
import org.json.JSONObject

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


/** Saldo das contas: quantas couberem, na ordem escolhida. */
class AccountsWidget : PaoDuroWidget() {
  override val kind = "accounts"
  override val hasTotal = true
  override fun route(scope: WidgetScope) = "cards"
  override fun choices(context: Context) = choicesOf(context, "accounts")

  override fun content(scope: WidgetScope): RemoteViews =
    // Com algumas contas escolhidas, o título avisa que o total é de todas
    scope.sectionList("accounts", if (scope.config.items.isEmpty()) R.string.pd_widget_accounts_title else R.string.pd_widget_accounts_total)
}

/** Faturas dos cartões, da que vence antes para a que vence depois. */
class CardsWidget : PaoDuroWidget() {
  override val kind = "cards"
  override val hasTotal = true
  override fun route(scope: WidgetScope) = "cards"
  override fun choices(context: Context) = choicesOf(context, "cards")
  override fun content(scope: WidgetScope): RemoteViews = scope.sectionList("cards", R.string.pd_widget_cards)
}

/** Caixinhas: quanto juntou e quanto falta para a meta. */
class VaultsWidget : PaoDuroWidget() {
  override val kind = "vaults"
  override val hasTotal = true
  override fun route(scope: WidgetScope) = "cards"
  override fun choices(context: Context) = choicesOf(context, "vaults")
  override fun content(scope: WidgetScope): RemoteViews = scope.sectionList("vaults", R.string.pd_widget_vaults)
}

/** Tetos do mês, do mais apertado para o mais folgado. */
class BudgetsWidget : PaoDuroWidget() {
  override val kind = "budgets"
  override fun route(scope: WidgetScope) = "goals"
  override fun choices(context: Context) = choicesOf(context, "budgets")
  override fun content(scope: WidgetScope): RemoteViews = scope.sectionList("budgets", R.string.pd_widget_budgets)
}

/** Resumo do mês: quanto ganhou, quanto gastou e o saldo. */
class MonthWidget : PaoDuroWidget() {
  override val kind = "month"
  override fun route(scope: WidgetScope) = "dashboard"

  override fun content(scope: WidgetScope): RemoteViews {
    val month = scope.section("month")
    val title = month?.text("title")?.let { scope.context.getString(R.string.pd_widget_month_of, it) } ?: scope.label(R.string.pd_widget_month)
    val balance = month?.text("balance")
      ?: return scope.numberContent(title, "—", scope.palette.muted, month?.text("empty") ?: scope.label(R.string.pd_widget_stale))
    val color = scope.palette.accent(month.text("balanceColor"), scope.palette.text)
    // Estreito e alto: os três números, um embaixo do outro
    if (scope.width < 180f && scope.height >= 150f) {
      return scope.listContent(
        title = title,
        headline = null,
        rows = listOf(WidgetRow(scope.label(R.string.pd_widget_balance), balance, valueColor = color)) + scope.monthRows(month),
        empty = ""
      )
    }
    return scope.numberContent(
      title = title,
      value = balance,
      valueColor = color,
      caption = "${scope.label(R.string.pd_widget_spent)} ${month.optString("expense")}",
      progress = if (month.isNull("progress")) null else month.optInt("progress"),
      progressColor = scope.palette.accent(if (month.optInt("progress") >= 100) "#F43F5E" else "#10B981", scope.palette.text),
      stats = scope.monthRows(month)
    )
  }
}

/** Painel: saldo, mês, próximas contas e o botão de lançar, tudo num widget só. */
class PanelWidget : PaoDuroWidget() {
  override val kind = "panel"
  override fun route(scope: WidgetScope) = "dashboard"
  override fun choices(context: Context) = listOf(
    WidgetChoice("month", context.getString(R.string.pd_widget_month)),
    WidgetChoice("bills", context.getString(R.string.pd_widget_bills))
  )

  override fun content(scope: WidgetScope): RemoteViews {
    val views = RemoteViews(scope.context.packageName, R.layout.pd_widget_panel)
    val palette = scope.palette
    val growth = scope.textGrowth
    val shows = { part: String -> scope.config.items.isEmpty() || part in scope.config.items }
    val balance = scope.section("accounts")?.text("headline")
    val value = scope.money(balance ?: "—")
    views.text(R.id.pd_title, scope.label(R.string.pd_widget_accounts), palette.muted, scope.sp(12f))
    views.text(R.id.pd_value, value, if (balance == null) palette.muted else palette.text, scope.fit(value, 24f, 12f, scope.width - 28f - 60f - (if (scope.showsEye) EYE_BESIDE_BUTTON else 0f)))
    scope.leaveRoomForEye(views, R.id.pd_header, eyeDp = EYE_BESIDE_BUTTON)
    views.tint(R.id.pd_launch_bg, scope.context.getColor(R.color.pd_widget_primary))
    views.tint(R.id.pd_launch_icon, scope.context.getColor(R.color.pd_widget_on_primary))
    views.setOnClickPendingIntent(R.id.pd_launch, scope.open("?initialClassification=despesa_variavel&focus=1"))

    var room = scope.height - 24f - 52f
    val month = scope.section("month")
    val withMonth = shows("month") && month?.text("balance") != null && room >= 40f * growth
    views.removeAllViews(R.id.pd_stats)
    views.show(R.id.pd_stats, withMonth)
    if (withMonth) {
      val color = palette.accent(month!!.text("balanceColor"), palette.text)
      val left = WidgetRow(scope.label(R.string.pd_widget_month_balance), month.optString("balance"), valueColor = color)
      // Três números só quando cabem legíveis
      scope.addStats(views, if (scope.width >= 250f) scope.monthRows(month) + left else scope.monthRows(month))
      room -= 40f * growth
    }

    val bills = scope.section("bills")
    val rows = itemsOf(bills).map { scope.rowOf(it) }
    val fit = ((room - 20f * growth) / (28.5f * growth + 6f)).toInt()
    val withBills = shows("bills") && fit >= 1
    views.show(R.id.pd_bills, withBills)
    views.removeAllViews(R.id.pd_rows)
    if (withBills) {
      val left = rows.size - fit
      val name = scope.label(R.string.pd_widget_bills)
      views.text(R.id.pd_bills_title, if (left > 0) scope.context.getString(R.string.pd_widget_more, name, left) else name, palette.muted, scope.sp(12f))
      for (row in rows.take(fit)) views.addView(R.id.pd_rows, scope.row(row, narrow = false, hasCaption = true, hasBar = false))
      views.show(R.id.pd_empty, rows.isEmpty())
      views.text(R.id.pd_empty, bills?.text("empty") ?: scope.label(R.string.pd_widget_stale), palette.muted, scope.sp(12f))
    }
    return views
  }
}

/** O toque do olho tem 48dp: o botão de lançar fica ao lado, não embaixo dele */
private const val EYE_BESIDE_BUTTON = 36f

private fun WidgetScope.monthRows(month: JSONObject) = listOf(
  WidgetRow(label(R.string.pd_widget_earned), month.optString("income"), valueColor = palette.accent("#10B981", palette.text)),
  WidgetRow(label(R.string.pd_widget_spent), month.optString("expense"), valueColor = palette.accent("#F43F5E", palette.text))
)

/** O que dá para escolher mostrar: os itens do último retrato. */
private fun choicesOf(context: Context, key: String): List<WidgetChoice> =
  itemsOf(WidgetStore.read(context).section(key)).map { WidgetChoice(it.optString("id"), it.optString("title")) }
