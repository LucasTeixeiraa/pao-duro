package expo.modules.homewidgets

import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Intent
import android.os.Build
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import org.json.JSONObject

/** Recebe do app o retrato dos próximos dias (já formatado) e redesenha os widgets. */
class HomeWidgetsModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("HomeWidgets")

    Function("update") { snapshot: String ->
      val context = appContext.reactContext ?: return@Function
      WidgetStore.save(context, snapshot)
      PaoDuroWidget.refreshAll(context)
    }

    Function("canPin") {
      val context = appContext.reactContext ?: return@Function false
      Build.VERSION.SDK_INT >= Build.VERSION_CODES.O &&
        AppWidgetManager.getInstance(context).isRequestPinAppWidgetSupported
    }

    Function("pin") { kind: String ->
      val context = appContext.reactContext ?: return@Function false
      val widget = PaoDuroWidget.KINDS[kind] ?: return@Function false
      Build.VERSION.SDK_INT >= Build.VERSION_CODES.O &&
        AppWidgetManager.getInstance(context).requestPinAppWidget(ComponentName(context, widget), null, null)
    }

    // Os que estão na tela inicial, um a um: dá para ter dois do mesmo tipo com ajustes diferentes
    Function("placed") {
      val context = appContext.reactContext ?: return@Function emptyList<Map<String, Any>>()
      val manager = AppWidgetManager.getInstance(context)
      PaoDuroWidget.KINDS.flatMap { (kind, widget) ->
        manager.getAppWidgetIds(ComponentName(context, widget)).map { id ->
          val size = WidgetSize.current(context, manager, id)
          mapOf(
            "id" to id,
            "kind" to kind,
            "width" to size.width.toInt(),
            "height" to size.height.toInt(),
            "custom" to (WidgetConfigStore.own(context, id) != null)
          )
        }
      }
    }

    Function("configure") { id: Int ->
      val activity = appContext.currentActivity ?: return@Function false
      activity.startActivity(
        Intent(activity, WidgetConfigActivity::class.java).putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, id)
      )
      true
    }

    Function("defaultBackground") {
      val context = appContext.reactContext ?: return@Function WidgetConfig.BG_APP
      WidgetConfigStore.default(context).background
    }

    // Vale para os que não têm ajuste próprio
    Function("setDefaultBackground") { background: String ->
      val context = appContext.reactContext ?: return@Function
      WidgetConfigStore.setDefault(context, WidgetConfig.fromJson(JSONObject().put("background", background)))
      PaoDuroWidget.refreshAll(context)
    }

    Constant("hasSystemColors") { Build.VERSION.SDK_INT >= Build.VERSION_CODES.S }
  }
}
