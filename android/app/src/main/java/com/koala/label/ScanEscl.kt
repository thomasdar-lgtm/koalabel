package com.koala.label

import android.content.Context
import android.graphics.BitmapFactory
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.pdf.PdfDocument
import android.net.nsd.NsdManager
import android.net.nsd.NsdServiceInfo
import android.net.wifi.WifiManager
import java.io.ByteArrayOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.security.SecureRandom
import java.security.cert.X509Certificate
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import javax.net.ssl.HttpsURLConnection
import javax.net.ssl.SSLContext
import javax.net.ssl.TrustManager
import javax.net.ssl.X509TrustManager

/** Scan sur l'imprimante Wi-Fi par eSCL (scan « universel » AirPrint / Mopria).
 *  L'Epson XP-432 l'annonce sur le port 443 avec un certificat qu'elle signe elle-même :
 *  on l'accepte pour cette connexion locale seulement. */
object ScanEscl {
    class Fail(msg: String) : Exception(msg)

    private const val PREF = "scan"
    private const val NS_PWG = "http://www.pwg.org/schemas/2010/12/sm"

    // ---- Connexion ----
    private val trustAll: SSLContext by lazy {
        SSLContext.getInstance("TLS").apply {
            init(null, arrayOf<TrustManager>(object : X509TrustManager {
                override fun checkClientTrusted(c: Array<X509Certificate>, a: String) {}
                override fun checkServerTrusted(c: Array<X509Certificate>, a: String) {}
                override fun getAcceptedIssuers(): Array<X509Certificate> = arrayOf()
            }), SecureRandom())
        }
    }
    private fun open(u: String, read: Int = 8000): HttpURLConnection {
        val c = URL(u).openConnection() as HttpURLConnection
        if (c is HttpsURLConnection) { c.sslSocketFactory = trustAll.socketFactory; c.setHostnameVerifier { _, _ -> true } }
        c.connectTimeout = 4000; c.readTimeout = read
        return c
    }
    private fun get(u: String, read: Int = 8000): Pair<Int, ByteArray> {
        val c = open(u, read)
        try {
            val code = c.responseCode
            val body = (if (code < 400) c.inputStream else c.errorStream)?.use { it.readBytes() } ?: ByteArray(0)
            return code to body
        } finally { c.disconnect() }
    }

    // ---- Trouver le scanner : adresse gardée, sinon recherche sur le Wi-Fi ----
    fun base(ctx: Context): String {
        val p = ctx.getSharedPreferences(PREF, Context.MODE_PRIVATE)
        p.getString("base", null)?.let { if (alive(it)) return it }
        val found = discover(ctx)
        for (b in found) if (alive(b)) { p.edit().putString("base", b).apply(); return b }
        throw Fail("Imprimante introuvable sur le Wi-Fi. Vérifie qu'elle est allumée et que le téléphone est sur le même Wi-Fi.")
    }
    fun forget(ctx: Context) = ctx.getSharedPreferences(PREF, Context.MODE_PRIVATE).edit().remove("base").apply()
    private fun alive(b: String) = runCatching { get(b + "ScannerCapabilities", 4000).first == 200 }.getOrDefault(false)

    private fun discover(ctx: Context): List<String> {
        val wifi = ctx.applicationContext.getSystemService(Context.WIFI_SERVICE) as WifiManager
        val lock = wifi.createMulticastLock("koalabel-scan").apply { setReferenceCounted(false); acquire() }
        try {
            val nsd = ctx.getSystemService(Context.NSD_SERVICE) as NsdManager
            val seen = mutableListOf<NsdServiceInfo>()
            val ls = listOf("_uscans._tcp", "_uscan._tcp").map { t ->
                object : NsdManager.DiscoveryListener {
                    override fun onServiceFound(s: NsdServiceInfo) { synchronized(seen) { seen += s } }
                    override fun onServiceLost(s: NsdServiceInfo) {}
                    override fun onDiscoveryStarted(t: String) {}
                    override fun onDiscoveryStopped(t: String) {}
                    override fun onStartDiscoveryFailed(t: String, e: Int) {}
                    override fun onStopDiscoveryFailed(t: String, e: Int) {}
                }.also { runCatching { nsd.discoverServices(t, NsdManager.PROTOCOL_DNS_SD, it) } }
            }
            val end = System.currentTimeMillis() + 5000
            while (System.currentTimeMillis() < end && synchronized(seen) { seen.isEmpty() }) Thread.sleep(200)
            Thread.sleep(600)
            ls.forEach { runCatching { nsd.stopServiceDiscovery(it) } }
            val out = mutableListOf<String>()
            for (s in synchronized(seen) { seen.toList() }) {
                val latch = CountDownLatch(1); var r: NsdServiceInfo? = null
                @Suppress("DEPRECATION")
                runCatching {
                    nsd.resolveService(s, object : NsdManager.ResolveListener {
                        override fun onResolveFailed(s: NsdServiceInfo, e: Int) { latch.countDown() }
                        override fun onServiceResolved(s: NsdServiceInfo) { r = s; latch.countDown() }
                    })
                }
                latch.await(3, TimeUnit.SECONDS)
                val x = r ?: continue
                @Suppress("DEPRECATION")
                val host = x.host?.hostAddress ?: continue
                val rs = x.attributes["rs"]?.let { String(it) }?.trim('/')?.ifEmpty { null } ?: "eSCL"
                val tls = x.serviceType.contains("uscans") || x.port == 443
                val h = if (host.contains(':')) "[$host]" else host
                out += "${if (tls) "https" else "http"}://$h:${x.port}/$rs/"
                if (!tls) out += "https://$h:443/$rs/"
            }
            return out.distinct()
        } finally { lock.release() }
    }

    // ---- Un scan de la vitre : renvoie le JPEG ----
    fun scan(ctx: Context, color: Boolean, dpiWanted: Int, wMm: Int = 210, hMm: Int = 297): Pair<ByteArray, Int> {
        val b = base(ctx)
        val caps = String(get(b + "ScannerCapabilities").second)
        val platen = caps.substringAfter("Platen", caps)
        fun num(tag: String) = Regex("<[^>]*:?$tag>(\\d+)<").find(platen)?.groupValues?.get(1)?.toInt()
        val maxW = num("MaxWidth") ?: 2550; val maxH = num("MaxHeight") ?: 3508
        val dpis = Regex("<[^>]*XResolution>(\\d+)<").findAll(platen).map { it.groupValues[1].toInt() }.toSortedSet()
        val dpi = dpis.filter { it <= dpiWanted }.maxOrNull() ?: dpis.firstOrNull() ?: dpiWanted
        val mode = when {
            color -> "RGB24"
            platen.contains("Grayscale8") -> "Grayscale8"
            else -> "RGB24"
        }
        // Zone depuis le coin repéré, en 1/300 de pouce (A4 = 2480 × 3508), limitée à la vitre
        val w = minOf(Math.round(wMm * 300 / 25.4f), maxW); val h = minOf(Math.round(hMm * 300 / 25.4f), maxH)
        val settings = """<?xml version="1.0" encoding="UTF-8"?>
<scan:ScanSettings xmlns:scan="http://schemas.hp.com/imaging/escl/2011/05/03" xmlns:pwg="$NS_PWG">
  <pwg:Version>2.0</pwg:Version>
  <pwg:ScanRegions>
    <pwg:ScanRegion>
      <pwg:Height>$h</pwg:Height>
      <pwg:ContentRegionUnits>escl:ThreeHundredthsOfInches</pwg:ContentRegionUnits>
      <pwg:Width>$w</pwg:Width>
      <pwg:XOffset>0</pwg:XOffset>
      <pwg:YOffset>0</pwg:YOffset>
    </pwg:ScanRegion>
  </pwg:ScanRegions>
  <pwg:InputSource>Platen</pwg:InputSource>
  <pwg:DocumentFormat>image/jpeg</pwg:DocumentFormat>
  <scan:ColorMode>$mode</scan:ColorMode>
  <scan:XResolution>$dpi</scan:XResolution>
  <scan:YResolution>$dpi</scan:YResolution>
</scan:ScanSettings>""".toByteArray()
        val c = open(b + "ScanJobs")
        val loc: String
        try {
            c.requestMethod = "POST"; c.doOutput = true
            c.setRequestProperty("Content-Type", "text/xml")
            c.outputStream.use { it.write(settings) }
            val code = c.responseCode
            if (code == 503) throw Fail("Le scanner est occupé. Réessaie dans un instant.")
            if (code !in 200..299) throw Fail("Le scanner a refusé le scan (code $code).")
            loc = c.getHeaderField("Location") ?: throw Fail("Le scanner n'a pas donné de travail de scan.")
        } finally { c.disconnect() }
        // L'adresse du travail peut être donnée en entier (parfois en http sur le port 443) : on garde le chemin
        val root = URL(b).let { "${it.protocol}://${it.host}:${it.port}" }
        val job = (if (loc.startsWith("http")) URL(loc).path else loc).let { if (it.startsWith("/")) root + it else b + it }.trimEnd('/')
        val end = System.currentTimeMillis() + 120_000
        while (true) {
            val (code, body) = get("$job/NextDocument", 90_000)
            if (code == 200 && body.isNotEmpty()) {
                runCatching { open(job).apply { requestMethod = "DELETE"; responseCode; disconnect() } }
                return body to dpi
            }
            if (code != 503 || System.currentTimeMillis() > end) throw Fail("Scan interrompu (code $code).")
            Thread.sleep(1000)
        }
    }

    // ---- PDF : une page par scan, à sa taille réelle ----
    fun toPdf(pages: List<Pair<ByteArray, Int>>): ByteArray {
        val pdf = PdfDocument()
        pages.forEachIndexed { n, (jpg, dpi) ->
            val bmp = BitmapFactory.decodeByteArray(jpg, 0, jpg.size) ?: return@forEachIndexed
            val pw = (bmp.width * 72f / dpi).toInt(); val ph = (bmp.height * 72f / dpi).toInt()
            val page = pdf.startPage(PdfDocument.PageInfo.Builder(pw, ph, n + 1).create())
            page.canvas.drawBitmap(bmp, null, RectF(0f, 0f, pw.toFloat(), ph.toFloat()), Paint(Paint.FILTER_BITMAP_FLAG))
            pdf.finishPage(page); bmp.recycle()
        }
        val out = ByteArrayOutputStream(); pdf.writeTo(out); pdf.close()
        return out.toByteArray()
    }
}
