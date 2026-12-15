package expo.modules.voiceinput

import android.app.Activity
import android.content.Intent
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * Ditado pelo reconhecedor de fala do Android (tela do sistema), em pt-BR e
 * preferindo o modelo offline. Não pede permissão de microfone ao app: quem
 * grava é o sistema, e só o texto volta.
 */
class VoiceInputModule : Module() {
  private var pending: Promise? = null

  override fun definition() = ModuleDefinition {
    Name("VoiceInput")

    Function("isAvailable") {
      val ctx = appContext.reactContext ?: return@Function false
      SpeechRecognizer.isRecognitionAvailable(ctx)
    }

    AsyncFunction("listen") { prompt: String, promise: Promise ->
      val activity = appContext.currentActivity
      if (activity == null) {
        promise.reject("E_NO_ACTIVITY", "Sem tela ativa para ouvir", null)
        return@AsyncFunction
      }
      pending?.resolve(null)
      pending = promise
      val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
        putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
        putExtra(RecognizerIntent.EXTRA_LANGUAGE, "pt-BR")
        putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, true)
        putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1)
        putExtra(RecognizerIntent.EXTRA_PROMPT, prompt)
      }
      try {
        activity.startActivityForResult(intent, REQUEST_CODE)
      } catch (e: Exception) {
        pending = null
        promise.reject("E_UNAVAILABLE", "Reconhecimento de fala indisponível", e)
      }
    }

    OnActivityResult { _, payload ->
      if (payload.requestCode != REQUEST_CODE) return@OnActivityResult
      val promise = pending ?: return@OnActivityResult
      pending = null
      if (payload.resultCode != Activity.RESULT_OK) {
        promise.resolve(null)
        return@OnActivityResult
      }
      val text = payload.data
        ?.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS)
        ?.firstOrNull()
      promise.resolve(text)
    }
  }

  companion object {
    private const val REQUEST_CODE = 4521
  }
}
