package expo.modules.homewidgets

import android.app.Activity
import android.appwidget.AppWidgetManager
import android.content.Intent
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.Bundle
import android.util.SizeF
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.view.WindowInsets
import android.widget.Button
import android.widget.CheckBox
import android.widget.FrameLayout
import android.widget.HorizontalScrollView
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.SeekBar
import android.widget.Switch
import android.widget.TextView

/**
 * "Personalizar widget": abre ao segurar o widget na tela inicial (Android 12+) ou por Ajustes ›
 * Widgets. É nativa porque o Android a chama fora do app; a prévia usa o mesmo desenho do widget.
 */
class WidgetConfigActivity : Activity() {
  private var widgetId = AppWidgetManager.INVALID_APPWIDGET_ID
  private lateinit var widget: PaoDuroWidget
  private lateinit var config: WidgetConfig
  private lateinit var snapshot: WidgetSnapshot
  private lateinit var preview: FrameLayout
  private lateinit var form: LinearLayout

  override fun onCreate(state: Bundle?) {
    super.onCreate(state)
    // Sair sem salvar não pode deixar um widget pela metade na tela inicial
    setResult(RESULT_CANCELED)
    widgetId = intent.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, widgetId)
    // A tela é aberta de fora do app: só aceita um id que seja de um widget nosso
    val found = PaoDuroWidget.kindOf(this, widgetId)?.let { PaoDuroWidget.create(it) }
    if (found == null) {
      finish()
      return
    }
    widget = found
    setResult(RESULT_CANCELED, resultIntent())
    config = state?.getString(STATE)?.let { WidgetConfig.fromJson(org.json.JSONObject(it)) } ?: WidgetConfigStore.of(this, widgetId)
    snapshot = WidgetStore.read(this)
    setContentView(buildScreen())
    render()
  }

  override fun onSaveInstanceState(outState: Bundle) {
    super.onSaveInstanceState(outState)
    if (::config.isInitialized) outState.putString(STATE, config.toJson().toString())
  }

  private fun resultIntent() = Intent().putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, widgetId)

  private fun update(next: WidgetConfig) {
    config = next
    render()
  }

  private fun finishWith(own: WidgetConfig?) {
    if (own == null) WidgetConfigStore.clear(this, widgetId) else WidgetConfigStore.save(this, widgetId, own)
    widget.onUpdate(this, AppWidgetManager.getInstance(this), intArrayOf(widgetId))
    setResult(RESULT_OK, resultIntent())
    finish()
  }

  // ─── Tela ──────────────────────────────────────────────────────────────────

  private fun buildScreen(): View {
    preview = FrameLayout(this).apply {
      // Fundo colorido: deixa ver a transparência
      background = GradientDrawable(GradientDrawable.Orientation.TL_BR, intArrayOf(0xFF3E5C8A.toInt(), 0xFF6B4E71.toInt(), 0xFF1F3B4D.toInt()))
        .apply { cornerRadius = dp(20).toFloat() }
      setPadding(dp(16), dp(16), dp(16), dp(16))
      importantForAccessibility = View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS
    }
    form = column()
    val title = text(getString(R.string.pd_widget_config), 20f, TEXT, bold = true)
    val top = column().apply {
      setPadding(dp(16), dp(12), dp(16), dp(12))
      addView(title, margins(bottom = 12))
      addView(preview, LinearLayout.LayoutParams(MATCH, WRAP))
    }
    val scroll = ScrollView(this).apply {
      addView(form.apply { setPadding(dp(16), 0, dp(16), dp(16)) })
    }
    val footer = LinearLayout(this).apply {
      setPadding(dp(16), dp(8), dp(16), dp(12))
      addView(button("Usar o padrão", main = false) { finishWith(null) }, weighted())
      addView(button("Salvar", main = true) { finishWith(config) }, weighted().apply { marginStart = dp(12) })
    }
    return column().apply {
      setBackgroundColor(BACKGROUND)
      addView(top)
      addView(scroll, LinearLayout.LayoutParams(MATCH, 0, 1f))
      addView(footer)
      setOnApplyWindowInsetsListener { view, insets ->
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
          val bars = insets.getInsets(WindowInsets.Type.systemBars() or WindowInsets.Type.displayCutout())
          view.setPadding(bars.left, bars.top, bars.right, bars.bottom)
        } else {
          @Suppress("DEPRECATION")
          view.setPadding(insets.systemWindowInsetLeft, insets.systemWindowInsetTop, insets.systemWindowInsetRight, insets.systemWindowInsetBottom)
        }
        insets
      }
    }
  }

  private fun render() {
    renderPreview()
    renderForm()
  }

  private fun renderPreview() {
    val real = WidgetSize.current(this, AppWidgetManager.getInstance(this), widgetId)
    val density = resources.displayMetrics.density
    val room = resources.displayMetrics.widthPixels / density - 64
    // Um widget de tela cheia não pode empurrar as opções para fora
    val size = SizeF(minOf(real.width, room), minOf(real.height, 200f))
    preview.removeAllViews()
    preview.layoutParams = preview.layoutParams.apply { height = dp(size.height.toInt() + 32) }
    val drawn = widget.draw(this, widgetId, config, snapshot, size).apply(applicationContext, preview)
    preview.addView(drawn, FrameLayout.LayoutParams(dp(size.width.toInt()), dp(size.height.toInt()), Gravity.CENTER))
    // Cobre os botões do widget: aqui é só para olhar
    preview.addView(View(this).apply { isClickable = true }, FrameLayout.LayoutParams(MATCH, MATCH))
  }

  private fun renderForm() {
    form.removeAllViews()
    val backgrounds = mutableListOf(
      WidgetConfig.BG_BLACK to "Preto",
      WidgetConfig.BG_APP to "Cinza do app",
      WidgetConfig.BG_CLEAR to "Transparente"
    )
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) backgrounds += WidgetConfig.BG_SYSTEM to "Cores do sistema"
    section("Fundo")
    chips(backgrounds, config.background) { picked ->
      // Preto e transparente começam sem contorno: some a moldura na tela AMOLED
      update(config.copy(background = picked, border = picked == WidgetConfig.BG_APP || picked == WidgetConfig.BG_SYSTEM))
    }
    if (config.background != WidgetConfig.BG_CLEAR) opacity()
    toggle("Contorno", config.border) { update(config.copy(border = it)) }
    if (config.background == WidgetConfig.BG_CLEAR || (config.background != WidgetConfig.BG_SYSTEM && config.opacity < 50)) {
      toggle("Texto escuro", config.darkText, "Para papel de parede claro") { update(config.copy(darkText = it)) }
    }

    section("Tamanho do texto")
    chips(listOf("small" to "Pequeno", "normal" to "Normal", "large" to "Grande"), config.textSize) { update(config.copy(textSize = it)) }

    val actions = widget.mainActions(this)
    if (actions.isNotEmpty()) {
      section("Botão principal", "É o único que aparece no tamanho 1x1")
      chips(actions.map { it.id to it.label }, config.mainAction) { update(config.copy(mainAction = it)) }
    }

    if (widget.hasValues || widget.hasTotal) section("Valores")
    if (widget.hasTotal) toggle("Mostrar o total", config.showTotal) { update(config.copy(showTotal = it)) }
    if (widget.hasValues) {
      toggle("Esconder valores", config.hideValues, "Toque no olho do widget para ver por alguns segundos") {
        update(config.copy(hideValues = it))
      }
    }

    val choices = widget.choices(this)
    if (choices.size > 1) {
      section("O que mostrar", "Aparecem na ordem em que você marcar. Sem marcar nada, mostra todos.")
      for (choice in choices) {
        val position = config.items.indexOf(choice.id)
        check(if (position >= 0) "${choice.label}  ·  ${position + 1}º" else choice.label, position >= 0) { on ->
          update(config.copy(items = if (on) config.items + choice.id else config.items - choice.id))
        }
      }
    }
  }

  private fun opacity() {
    val label = text("Opacidade do fundo: ${config.opacity}%", 14f, TEXT)
    form.addView(label, margins(top = 12))
    val bar = SeekBar(this).apply {
      max = 20
      progress = config.opacity / 5
      minimumHeight = dp(48)
      contentDescription = "Opacidade do fundo"
      setOnSeekBarChangeListener(object : SeekBar.OnSeekBarChangeListener {
        override fun onProgressChanged(bar: SeekBar, value: Int, fromUser: Boolean) {
          if (!fromUser) return
          config = config.copy(opacity = value * 5)
          label.text = "Opacidade do fundo: ${config.opacity}%"
          renderPreview()
        }
        override fun onStartTrackingTouch(bar: SeekBar) = Unit
        // Redesenha o formulário só ao soltar: trocar a barra no meio do arraste perderia o toque
        override fun onStopTrackingTouch(bar: SeekBar) = renderForm()
      })
    }
    form.addView(bar, LinearLayout.LayoutParams(MATCH, dp(48)))
  }

  // ─── Peças ─────────────────────────────────────────────────────────────────

  private fun section(title: String, hint: String? = null) {
    form.addView(text(title, 13f, MUTED, bold = true), margins(top = 20, bottom = if (hint == null) 8 else 2))
    if (hint != null) form.addView(text(hint, 12f, MUTED), margins(bottom = 8))
  }

  private fun chips(options: List<Pair<String, String>>, selected: String, onPick: (String) -> Unit) {
    val row = LinearLayout(this)
    for ((id, label) in options) {
      val on = id == selected
      val chip = text(label, 14f, if (on) ON_PRIMARY else TEXT, bold = on).apply {
        gravity = Gravity.CENTER
        minHeight = dp(48)
        setPadding(dp(16), 0, dp(16), 0)
        background = pill(if (on) PRIMARY else SURFACE)
        isClickable = true
        isFocusable = true
        isSelected = on
        contentDescription = if (on) "$label, selecionado" else label
        setOnClickListener { if (!on) onPick(id) }
      }
      row.addView(chip, LinearLayout.LayoutParams(WRAP, WRAP).apply { marginEnd = dp(8) })
    }
    form.addView(HorizontalScrollView(this).apply {
      isHorizontalScrollBarEnabled = false
      addView(row)
    })
  }

  private fun toggle(label: String, value: Boolean, hint: String? = null, onChange: (Boolean) -> Unit) {
    form.addView(Switch(this).apply {
      text = label
      textSize = 15f
      setTextColor(TEXT)
      minHeight = dp(48)
      isChecked = value
      setOnCheckedChangeListener { _, on -> onChange(on) }
    }, margins(top = 4))
    if (hint != null) form.addView(text(hint, 12f, MUTED))
  }

  private fun check(label: String, value: Boolean, onChange: (Boolean) -> Unit) {
    form.addView(CheckBox(this).apply {
      text = label
      textSize = 15f
      setTextColor(TEXT)
      minHeight = dp(48)
      isChecked = value
      setOnCheckedChangeListener { _, on -> onChange(on) }
    }, LinearLayout.LayoutParams(MATCH, WRAP))
  }

  private fun button(label: String, main: Boolean, onPress: () -> Unit) = Button(this).apply {
    text = label
    isAllCaps = false
    textSize = 15f
    stateListAnimator = null
    setTextColor(if (main) ON_PRIMARY else TEXT)
    background = pill(if (main) PRIMARY else SURFACE)
    minHeight = dp(52)
    setOnClickListener { onPress() }
  }

  private fun text(value: String, size: Float, color: Int, bold: Boolean = false) = TextView(this).apply {
    text = value
    textSize = size
    setTextColor(color)
    if (bold) typeface = Typeface.DEFAULT_BOLD
  }

  private fun column() = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
  private fun pill(color: Int) = GradientDrawable().apply { setColor(color); cornerRadius = dp(26).toFloat() }
  private fun weighted() = LinearLayout.LayoutParams(0, dp(52), 1f)
  private fun margins(top: Int = 0, bottom: Int = 0) =
    LinearLayout.LayoutParams(MATCH, WRAP).apply { topMargin = dp(top); bottomMargin = dp(bottom) }
  private fun dp(value: Int) = (value * resources.displayMetrics.density).toInt()

  private companion object {
    const val STATE = "config"
    const val MATCH = ViewGroup.LayoutParams.MATCH_PARENT
    const val WRAP = ViewGroup.LayoutParams.WRAP_CONTENT
    // Espelho de src/theme/colors.ts
    val BACKGROUND = Color.parseColor("#07090E")
    val SURFACE = Color.parseColor("#171C29")
    val TEXT = Color.parseColor("#F8FAFC")
    val MUTED = Color.parseColor("#94A3B8")
    val PRIMARY = Color.parseColor("#10B981")
    val ON_PRIMARY = Color.parseColor("#04130D")
  }
}
