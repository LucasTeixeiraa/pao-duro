package expo.modules.notificationcapture

import android.content.Context
import android.content.Intent
import android.provider.Settings
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class NotificationCaptureModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("NotificationCapture")

    Events("onCaptured")

    OnStartObserving("onCaptured") {
      NotificationCaptureService.listener = { sendEvent("onCaptured") }
    }

    OnStopObserving("onCaptured") {
      NotificationCaptureService.listener = null
    }

    Function("isPermissionGranted") {
      val enabled = Settings.Secure.getString(context.contentResolver, "enabled_notification_listeners")
      enabled?.split(":")?.any { it.startsWith(context.packageName + "/") } == true
    }

    Function("openPermissionSettings") {
      val intent = Intent(Settings.ACTION_NOTIFICATION_LISTENER_SETTINGS)
        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      context.startActivity(intent)
    }

    Function("setAllowedPackages") { packages: List<String> ->
      CaptureBuffer.setAllowedPackages(context, packages)
    }

    AsyncFunction("drain") {
      CaptureBuffer.drain(context)
    }
  }
}
