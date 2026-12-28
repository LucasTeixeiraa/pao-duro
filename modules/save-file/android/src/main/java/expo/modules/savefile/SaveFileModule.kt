package expo.modules.savefile

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.provider.DocumentsContract
import android.provider.OpenableColumns
import expo.modules.kotlin.Promise
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.io.IOException
import kotlin.concurrent.thread

/**
 * Salva um arquivo do app no lugar que a pessoa escolher, pela tela "Salvar em"
 * do sistema (ACTION_CREATE_DOCUMENT). Não pede permissão de armazenamento: o
 * Android libera só o arquivo criado.
 */
class SaveFileModule : Module() {
  private class Request(val source: File, val promise: Promise)

  private var pending: Request? = null

  override fun definition() = ModuleDefinition {
    Name("SaveFile")

    AsyncFunction("saveAs") { sourceUri: String, name: String, mimeType: String, promise: Promise ->
      val activity = appContext.currentActivity
      val source = Uri.parse(sourceUri).path?.let { File(it) }
      if (activity == null || source == null || !source.isFile) {
        promise.reject("E_SAVE_FILE", "O arquivo não ficou pronto para salvar. Tente de novo.", null)
        return@AsyncFunction
      }
      pending?.promise?.resolve(null)
      pending = Request(source, promise)
      val intent = Intent(Intent.ACTION_CREATE_DOCUMENT).apply {
        addCategory(Intent.CATEGORY_OPENABLE)
        type = mimeType
        putExtra(Intent.EXTRA_TITLE, name)
      }
      try {
        activity.startActivityForResult(intent, REQUEST_CODE)
      } catch (e: Exception) {
        pending = null
        promise.reject("E_SAVE_FILE", "Este celular não tem onde salvar arquivos. Use Compartilhar.", e)
      }
    }

    OnActivityResult { _, payload ->
      if (payload.requestCode != REQUEST_CODE) return@OnActivityResult
      val request = pending ?: return@OnActivityResult
      pending = null
      val target = payload.data?.data
      val context = appContext.reactContext
      if (payload.resultCode != Activity.RESULT_OK || target == null || context == null) {
        request.promise.resolve(null)
        return@OnActivityResult
      }
      // Um backup grande travaria a tela se fosse copiado aqui
      thread {
        try {
          copy(context, request.source, target)
          request.promise.resolve(displayName(context, target) ?: request.source.name)
        } catch (e: Exception) {
          // Um arquivo pela metade pareceria um backup bom
          runCatching { DocumentsContract.deleteDocument(context.contentResolver, target) }
          request.promise.reject("E_SAVE_FILE", "O arquivo não coube ou o lugar escolhido não aceitou. Tente em outra pasta.", e)
        }
      }
    }
  }

  private fun copy(context: Context, source: File, target: Uri) {
    val output = context.contentResolver.openOutputStream(target, "wt") ?: throw IOException("sem saída")
    val copied = output.use { out -> source.inputStream().use { it.copyTo(out) } }
    if (copied != source.length()) throw IOException("cópia incompleta")
  }

  private fun displayName(context: Context, uri: Uri): String? = runCatching {
    context.contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use {
      if (it.moveToFirst()) it.getString(0) else null
    }
  }.getOrNull()

  companion object {
    private const val REQUEST_CODE = 4533
  }
}
