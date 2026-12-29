package expo.modules.homewidgets

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject

/** Aparência e conteúdo de um widget. Sem configuração própria, ele segue o padrão do app. */
data class WidgetConfig(
  /** app (cinza do app), black (preto AMOLED), clear (transparente) ou system (cores do Android 12+) */
  val background: String = BG_APP,
  /** 0 a 100; não vale para o transparente */
  val opacity: Int = 100,
  val border: Boolean = true,
  /** Texto escuro, para papel de parede claro com fundo transparente */
  val darkText: Boolean = false,
  /** small, normal ou large */
  val textSize: String = "normal",
  /** Esconde os valores deste widget até tocar no olho */
  val hideValues: Boolean = false,
  /** Ids escolhidos (contas, cartões…), na ordem; vazio = todos */
  val items: List<String> = emptyList(),
  val showTotal: Boolean = true,
  /** Lançar rápido: o que o botão único (1x1) abre */
  val mainAction: String = "expense"
) {
  val textScale: Float
    get() = when (textSize) {
      "small" -> 0.88f
      "large" -> 1.18f
      else -> 1f
    }

  fun toJson(): JSONObject = JSONObject()
    .put("background", background)
    .put("opacity", opacity)
    .put("border", border)
    .put("darkText", darkText)
    .put("textSize", textSize)
    .put("hideValues", hideValues)
    .put("items", JSONArray(items))
    .put("showTotal", showTotal)
    .put("mainAction", mainAction)

  companion object {
    const val BG_APP = "app"
    const val BG_BLACK = "black"
    const val BG_CLEAR = "clear"
    const val BG_SYSTEM = "system"

    fun fromJson(json: JSONObject): WidgetConfig {
      val base = WidgetConfig()
      val ids = json.optJSONArray("items")
      val background = json.optString("background", base.background)
      return WidgetConfig(
        background = background,
        opacity = json.optInt("opacity", base.opacity).coerceIn(0, 100),
        // Preto e transparente ficam melhores sem o contorno
        border = json.optBoolean("border", background == BG_APP),
        darkText = json.optBoolean("darkText", base.darkText),
        textSize = json.optString("textSize", base.textSize),
        hideValues = json.optBoolean("hideValues", base.hideValues),
        items = if (ids == null) emptyList() else (0 until ids.length()).map { ids.optString(it) },
        showTotal = json.optBoolean("showTotal", base.showTotal),
        mainAction = json.optString("mainAction", base.mainAction)
      )
    }
  }
}

/** Configurações guardadas neste aparelho: a padrão e a de cada widget (pelo id que o Android dá). */
object WidgetConfigStore {
  private const val PREFS = "pd_widget_config"
  private const val DEFAULT = "default"
  /** Abaixo dos 10 s em que o Android congela o processo sem uso: assim quem esconde é o próprio app */
  const val REVEAL_MS = 8_000L

  private fun prefs(context: Context) = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

  private fun read(context: Context, key: String): WidgetConfig? = try {
    prefs(context).getString(key, null)?.let { WidgetConfig.fromJson(JSONObject(it)) }
  } catch (_: Exception) {
    null
  }

  fun default(context: Context): WidgetConfig = read(context, DEFAULT) ?: WidgetConfig()

  fun setDefault(context: Context, config: WidgetConfig) {
    prefs(context).edit().putString(DEFAULT, config.toJson().toString()).apply()
  }

  fun own(context: Context, id: Int): WidgetConfig? = read(context, "w$id")

  fun of(context: Context, id: Int): WidgetConfig = own(context, id) ?: default(context)

  fun save(context: Context, id: Int, config: WidgetConfig) {
    prefs(context).edit().putString("w$id", config.toJson().toString()).apply()
  }

  /** Volta a seguir o padrão (ou o widget saiu da tela). */
  fun clear(context: Context, id: Int) {
    prefs(context).edit().remove("w$id").remove("reveal$id").apply()
  }

  /** O olho mostra os valores por meio minuto. Devolve até quando, ou 0 se escondeu. */
  fun toggleReveal(context: Context, id: Int): Long {
    val until = if (isRevealed(context, id)) 0L else System.currentTimeMillis() + REVEAL_MS
    prefs(context).edit().putLong("reveal$id", until).apply()
    return until
  }

  fun isRevealed(context: Context, id: Int): Boolean =
    prefs(context).getLong("reveal$id", 0L) > System.currentTimeMillis()
}
