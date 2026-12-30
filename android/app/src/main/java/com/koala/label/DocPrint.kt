package com.koala.label

import android.app.Activity
import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Color
import android.graphics.Matrix
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.pdf.PdfDocument
import android.media.ExifInterface
import android.os.Bundle
import android.os.CancellationSignal
import android.os.ParcelFileDescriptor
import android.print.PageRange
import android.print.PrintAttributes
import android.print.PrintDocumentAdapter
import android.print.PrintDocumentInfo
import android.print.PrintManager
import java.io.ByteArrayInputStream
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream

/** Impression A4 sur une imprimante classique (Epson en Wi-Fi…) par le service d'impression d'Android.
 *  PDF : envoyé tel quel. Images : réunies dans un PDF, une par page A4, à la plus grande taille possible. */
object DocPrint {
    class Doc(val name: String, val mime: String, val bytes: ByteArray)

    fun print(act: Activity, docs: List<Doc>, color: Boolean = true) {
        val dir = File(act.cacheDir, "print").apply { mkdirs(); listFiles()?.forEach { it.delete() } }
        val jobs = mutableListOf<Pair<String, File>>()
        docs.filter { it.mime == "application/pdf" }.forEachIndexed { k, d ->
            val f = File(dir, "doc$k.pdf"); f.writeBytes(d.bytes); jobs += d.name to f
        }
        val imgs = docs.filter { it.mime.startsWith("image/") }
        if (imgs.isNotEmpty()) {
            val f = File(dir, "images.pdf"); imagesToPdf(imgs.map { it.bytes }, f)
            jobs += (if (imgs.size == 1) imgs[0].name else "${imgs.size} images") to f
        }
        if (jobs.isEmpty()) throw IllegalArgumentException("Ni PDF ni image")
        val pm = act.getSystemService(Context.PRINT_SERVICE) as PrintManager
        val attrs = PrintAttributes.Builder()
            .setMediaSize(PrintAttributes.MediaSize.ISO_A4)
            .setColorMode(if (color) PrintAttributes.COLOR_MODE_COLOR else PrintAttributes.COLOR_MODE_MONOCHROME)
            .build()
        for ((name, f) in jobs) pm.print("KoaLabel – $name", FileAdapter(name, f), attrs)
    }

    private class FileAdapter(val name: String, val file: File) : PrintDocumentAdapter() {
        override fun onLayout(old: PrintAttributes?, new: PrintAttributes, cancel: CancellationSignal,
                              cb: LayoutResultCallback, extras: Bundle?) {
            if (cancel.isCanceled) { cb.onLayoutCancelled(); return }
            cb.onLayoutFinished(PrintDocumentInfo.Builder(name)
                .setContentType(PrintDocumentInfo.CONTENT_TYPE_DOCUMENT).build(), old == null)
        }
        override fun onWrite(pages: Array<out PageRange>, dest: ParcelFileDescriptor, cancel: CancellationSignal,
                             cb: WriteResultCallback) {
            try {
                FileInputStream(file).use { i -> FileOutputStream(dest.fileDescriptor).use { o -> i.copyTo(o) } }
                if (cancel.isCanceled) cb.onWriteCancelled() else cb.onWriteFinished(arrayOf(PageRange.ALL_PAGES))
            } catch (e: Exception) { cb.onWriteFailed(e.message) }
        }
    }

    // A4 en points (1/72 po) ; marge 8 mm ; page tournée en paysage pour une image en largeur
    fun imagesToPdf(list: List<ByteArray>, out: File) {
        val pdf = PdfDocument()
        val margin = 8 * 72f / 25.4f
        list.forEachIndexed { n, bytes ->
            val bmp = decode(bytes) ?: return@forEachIndexed
            val land = bmp.width > bmp.height
            val pw = if (land) 842 else 595; val ph = if (land) 595 else 842
            val page = pdf.startPage(PdfDocument.PageInfo.Builder(pw, ph, n + 1).create())
            val aw = pw - 2 * margin; val ah = ph - 2 * margin
            val k = minOf(aw / bmp.width, ah / bmp.height)
            val w = bmp.width * k; val h = bmp.height * k
            val x = (pw - w) / 2; val y = (ph - h) / 2
            page.canvas.drawColor(Color.WHITE)
            page.canvas.drawBitmap(bmp, null, RectF(x, y, x + w, y + h), Paint(Paint.FILTER_BITMAP_FLAG))
            pdf.finishPage(page); bmp.recycle()
        }
        FileOutputStream(out).use { pdf.writeTo(it) }
        pdf.close()
    }

    // Décodage jusqu'à ~3500 px (≈ 300 ppp sur A4), rotation de l'appareil photo appliquée
    private fun decode(bytes: ByteArray): Bitmap? {
        val o = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        BitmapFactory.decodeByteArray(bytes, 0, bytes.size, o)
        if (o.outWidth <= 0) return null
        var sample = 1
        while (maxOf(o.outWidth, o.outHeight) / (sample * 2) >= 3500) sample *= 2
        var bmp = BitmapFactory.decodeByteArray(bytes, 0, bytes.size, BitmapFactory.Options().apply { inSampleSize = sample }) ?: return null
        val turn = runCatching {
            when (ExifInterface(ByteArrayInputStream(bytes)).getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL)) {
                ExifInterface.ORIENTATION_ROTATE_90 -> 90f
                ExifInterface.ORIENTATION_ROTATE_180 -> 180f
                ExifInterface.ORIENTATION_ROTATE_270 -> 270f
                else -> 0f
            }
        }.getOrDefault(0f)
        if (turn != 0f) bmp = Bitmap.createBitmap(bmp, 0, 0, bmp.width, bmp.height, Matrix().apply { postRotate(turn) }, true)
        return bmp
    }
}
