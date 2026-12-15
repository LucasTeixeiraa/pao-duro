package expo.modules.receiptimport

import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.pdf.PdfRenderer
import android.net.Uri
import android.os.Build
import android.os.ParcelFileDescriptor
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * Comprovante compartilhado com o app (imagem, PDF ou texto) e OCR no aparelho.
 * Nada vai para a nuvem: o ML Kit roda com o modelo embutido.
 */
class ReceiptImportModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  private var pending: Map<String, String?>? = null

  private fun readShare(intent: Intent?): Map<String, String?>? {
    if (intent?.action != Intent.ACTION_SEND) return null
    val type = intent.type ?: return null
    val uri: Uri? = if (Build.VERSION.SDK_INT >= 33) {
      intent.getParcelableExtra(Intent.EXTRA_STREAM, Uri::class.java)
    } else {
      @Suppress("DEPRECATION") intent.getParcelableExtra(Intent.EXTRA_STREAM)
    }
    val text = intent.getStringExtra(Intent.EXTRA_TEXT)
    // Consome o intent: reabrir o app não importa o mesmo comprovante de novo
    intent.action = null
    // O Android reentrega o intent original quando recria a tarefa (processo morto):
    // guarda uma marca do último compartilhamento tratado e ignora a repetição
    val mark = "$type|${uri ?: ""}|${text ?: ""}".hashCode().toString()
    val prefs = context.getSharedPreferences("receipt_import", Context.MODE_PRIVATE)
    if (prefs.getString("last_share", null) == mark) return null
    prefs.edit().putString("last_share", mark).apply()
    return mapOf("mimeType" to type, "uri" to uri?.toString(), "text" to text)
  }

  override fun definition() = ModuleDefinition {
    Name("ReceiptImport")

    Events("onShare")

    OnNewIntent { intent ->
      readShare(intent)?.let {
        pending = it
        sendEvent("onShare")
      }
    }

    Function("takeShared") {
      val fromLaunch = readShare(appContext.currentActivity?.intent)
      val result = pending ?: fromLaunch
      pending = null
      result
    }

    AsyncFunction("recognizeText") { uriString: String, mimeType: String, promise: Promise ->
      try {
        val uri = Uri.parse(uriString)
        val image = if (mimeType == "application/pdf") {
          InputImage.fromBitmap(renderFirstPdfPage(uri), 0)
        } else {
          InputImage.fromFilePath(context, uri)
        }
        TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS)
          .process(image)
          .addOnSuccessListener { promise.resolve(it.text) }
          .addOnFailureListener { promise.reject("ERR_OCR", it.message ?: "Falha no OCR", it) }
      } catch (e: Exception) {
        promise.reject("ERR_OCR", e.message ?: "Falha ao ler o arquivo", e)
      }
    }
  }

  private fun renderFirstPdfPage(uri: Uri): Bitmap {
    val fd: ParcelFileDescriptor = context.contentResolver.openFileDescriptor(uri, "r")
      ?: throw IllegalArgumentException("PDF inacessível")
    fd.use {
      PdfRenderer(it).use { renderer ->
        renderer.openPage(0).use { page ->
          // 2x a resolução nominal: o OCR erra menos em comprovantes de letra miúda
          val bitmap = Bitmap.createBitmap(page.width * 2, page.height * 2, Bitmap.Config.ARGB_8888)
          bitmap.eraseColor(Color.WHITE)
          page.render(bitmap, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
          return bitmap
        }
      }
    }
  }
}
