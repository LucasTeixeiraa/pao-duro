package expo.modules.homewidgets

import android.app.AlarmManager
import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Paint
import android.graphics.Typeface
import android.net.Uri
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.util.SizeF
import android.widget.RemoteViews
import org.json.JSONObject

/** Um item que a pessoa pode escolher mostrar (conta, cartão, caixinha, categoria). */
class WidgetChoice(val id: String, val label: String)

/**
 * Base dos widgets. Cada um diz só o que desenhar em `content`; fundo, tamanhos, configuração,
 * olho dos valores e atualização ficam aqui.
 */
abstract class PaoDuroWidget : AppWidgetProvider() {
  abstract val kind: String

  /** Rota aberta ao tocar no widget (null = só os botões de dentro abrem algo) */
  protected abstract fun route(scope: WidgetScope): String?
  protected abstract fun content(scope: WidgetScope): RemoteViews

  /** Mostra dinheiro? Então oferece esconder os valores. */
  open val hasValues: Boolean = true
  /** Tem um total no topo que dá para desligar? */
  open val hasTotal: Boolean = false
  /** Opções de "O que mostrar"; vazio = não se aplica */
  open fun choices(context: Context): List<WidgetChoice> = emptyList()
  /** Opções do botão único; vazio = não se aplica */
  open fun mainActions(context: Context): List<WidgetChoice> = emptyList()

  override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
    for (id in ids) redraw(context, manager, id, manager.getAppWidgetOptions(id))
  }

  override fun onAppWidgetOptionsChanged(context: Context, manager: AppWidgetManager, id: Int, options: Bundle) {
    redraw(context, manager, id, options)
  }

  override fun onDeleted(context: Context, ids: IntArray) {
    for (id in ids) WidgetConfigStore.clear(context, id)
  }

  override fun onReceive(context: Context, intent: Intent) {
    val id = intent.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID)
    when (intent.action) {
      ACTION_TOGGLE_VALUES -> {
        val until = WidgetConfigStore.toggleReveal(context, id)
        refresh(context, id)
        if (until > 0) {
          // Esconde de novo sozinho, com o processo ainda vivo depois do toque
          val app = context.applicationContext
          Handler(Looper.getMainLooper()).postDelayed({ refresh(app, id) }, WidgetConfigStore.REVEAL_MS + 100)
          // Reserva, se o processo morrer antes: o Android adia este alarme por minutos
          context.getSystemService(AlarmManager::class.java)?.set(AlarmManager.RTC, until + 200, broadcast(context, ACTION_REFRESH, id))
        }
      }
      ACTION_REFRESH -> refresh(context, id)
      else -> super.onReceive(context, intent)
    }
  }

  private fun refresh(context: Context, id: Int) {
    val manager = AppWidgetManager.getInstance(context)
    redraw(context, manager, id, manager.getAppWidgetOptions(id))
  }

  private fun redraw(context: Context, manager: AppWidgetManager, id: Int, options: Bundle) {
    val config = WidgetConfigStore.of(context, id)
    val snapshot = WidgetStore.read(context)
    manager.updateAppWidget(id, WidgetSize.build(context, manager, id, options) { size -> draw(context, id, config, snapshot, size) })
  }

  /** O widget inteiro num tamanho. Também desenha a prévia da tela de configuração. */
  fun draw(context: Context, id: Int, config: WidgetConfig, snapshot: WidgetSnapshot, size: SizeF): RemoteViews {
    val scope = WidgetScope(context, id, config, snapshot, size.width, size.height, broadcast(context, ACTION_TOGGLE_VALUES, id))
    val views = RemoteViews(context.packageName, R.layout.pd_widget_frame)
    val palette = scope.palette
    views.tint(R.id.pd_bg, palette.background)
    views.setInt(R.id.pd_bg, "setImageAlpha", palette.backgroundAlpha)
    views.show(R.id.pd_border, palette.border != null)
    palette.border?.let { views.setImageViewResource(R.id.pd_border, it) }
    views.removeAllViews(R.id.pd_slot)
    views.addView(R.id.pd_slot, content(scope))
    views.show(R.id.pd_eye, scope.showsEye)
    if (scope.showsEye) {
      views.setImageViewResource(R.id.pd_eye, if (scope.isRevealed) R.drawable.pd_widget_ic_eye_off else R.drawable.pd_widget_ic_eye)
      views.setContentDescription(R.id.pd_eye, scope.label(if (scope.isRevealed) R.string.pd_widget_hide else R.string.pd_widget_show))
      views.tint(R.id.pd_eye, palette.muted)
      views.setOnClickPendingIntent(R.id.pd_eye, scope.toggleValues)
    }
    route(scope)?.let { views.setOnClickPendingIntent(android.R.id.background, scope.open(it)) }
    return views
  }

  private fun broadcast(context: Context, action: String, id: Int): PendingIntent = PendingIntent.getBroadcast(
    context,
    id,
    Intent(context, javaClass).setAction(action).putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, id),
    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
  )

  companion object {
    private const val ACTION_TOGGLE_VALUES = "expo.modules.homewidgets.TOGGLE_VALUES"
    private const val ACTION_REFRESH = "expo.modules.homewidgets.REFRESH"

    /** Tipos na ordem da galeria. O nome é o mesmo de `WidgetKind`, no JS. */
    val KINDS: Map<String, Class<out PaoDuroWidget>> = linkedMapOf(
      "today" to TodayWidget::class.java,
      "launch" to LaunchWidget::class.java,
      "accounts" to AccountsWidget::class.java,
      "month" to MonthWidget::class.java,
      "bills" to BillsWidget::class.java,
      "cards" to CardsWidget::class.java,
      "budgets" to BudgetsWidget::class.java,
      "vaults" to VaultsWidget::class.java,
      "house" to HouseWidget::class.java,
      "panel" to PanelWidget::class.java
    )

    fun create(kind: String): PaoDuroWidget? = KINDS[kind]?.getDeclaredConstructor()?.newInstance()

    /** Que widget nosso tem este id? null se não for do app. */
    fun kindOf(context: Context, id: Int): String? {
      val provider = AppWidgetManager.getInstance(context).getAppWidgetInfo(id)?.provider ?: return null
      if (provider.packageName != context.packageName) return null
      return KINDS.entries.firstOrNull { it.value.name == provider.className }?.key
    }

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

/** Tudo o que um widget precisa para se desenhar num tamanho. */
class WidgetScope(
  val context: Context,
  val id: Int,
  val config: WidgetConfig,
  private val snapshot: WidgetSnapshot,
  /** Tamanho em dp */
  val width: Float,
  val height: Float,
  val toggleValues: PendingIntent
) {
  val palette = WidgetTheme.palette(context, config)
  /** A pessoa tocou no olho há poucos segundos */
  val isRevealed: Boolean = WidgetConfigStore.isRevealed(context, id)
  private val hidden: Boolean = config.hideValues && !isRevealed
  /** Quanto o texto cresce: o tamanho escolhido no widget e a fonte do sistema */
  val textGrowth: Float = config.textScale * context.resources.configuration.fontScale.coerceAtLeast(1f)

  /** O olho só aparece se é este widget que esconde: com "Ocultar valores" no app, não há o que mostrar. */
  val showsEye: Boolean = config.hideValues && !snapshot.appHidesValues && width >= 100f
  /** Barras também contam quanto já foi */
  val hidesBars: Boolean = hidden

  fun section(key: String): JSONObject? = snapshot.section(key)

  fun sp(base: Float): Float = base * config.textScale

  /** Texto com dinheiro: mascara cada valor quando este widget esconde. */
  fun money(text: String): String = if (hidden) AMOUNT.replace(text, "R\\$ ••••") else text

  fun label(res: Int): String = context.getString(res)

  private val paint = Paint().apply { typeface = Typeface.DEFAULT_BOLD }

  /** Largura do texto em dp, já com a fonte do sistema. */
  fun textWidth(text: String, sp: Float): Float {
    paint.textSize = sp * context.resources.configuration.fontScale
    return paint.measureText(text)
  }

  /** Maior letra em que o texto cabe na largura (dp). O autosize do Android não segue o tamanho escolhido. */
  fun fit(text: String, maxSp: Float, minSp: Float, widthDp: Float): Float {
    var size = sp(maxSp)
    while (size > minSp && textWidth(text, size) > widthDp) size -= 1f
    return size.coerceAtLeast(minSp)
  }

  /** Abre uma rota do app, como os atalhos do ícone. */
  fun open(route: String): PendingIntent {
    val intent = Intent(Intent.ACTION_VIEW, Uri.parse("budgetcontrol:///$route"))
      .setPackage(context.packageName)
      .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
    return PendingIntent.getActivity(
      context, route.hashCode(), intent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )
  }

  private companion object {
    val AMOUNT = Regex("R\\$[\\s\\u00A0]*-?\\d[\\d.]*(,\\d{1,2})?")
  }
}

/** Texto do bloco, ou null quando falta. */
internal fun JSONObject.text(key: String): String? = if (isNull(key)) null else optString(key).ifEmpty { null }
