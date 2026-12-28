package expo.modules.homewidgets

import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.os.Build
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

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

    Function("placed") {
      val context = appContext.reactContext ?: return@Function emptyMap<String, Int>()
      val manager = AppWidgetManager.getInstance(context)
      PaoDuroWidget.KINDS.mapValues { manager.getAppWidgetIds(ComponentName(context, it.value)).size }
    }
  }
}
