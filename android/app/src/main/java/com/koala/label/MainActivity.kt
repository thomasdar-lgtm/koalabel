package com.koala.label

import android.Manifest
import android.annotation.SuppressLint
import android.content.ContentValues
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Matrix
import android.media.ExifInterface
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.provider.MediaStore
import android.provider.OpenableColumns
import android.util.Base64
import android.view.ViewGroup
import android.webkit.JavascriptInterface
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.webkit.WebViewAssetLoader
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.io.File
import kotlin.concurrent.thread

class MainActivity : ComponentActivity() {
    private lateinit var web: WebView
    private lateinit var printer: Printer
    private lateinit var niimbot: Niimbot
    private var pageReady = false
    private val pending = mutableListOf<JSONObject>()
    private var update: UpdateInfo? = null
    private var lastCheck = 0L
    private var downloading = false

    private var fileCb: ValueCallback<Array<Uri>>? = null
    private val pickPdf = registerForActivityResult(ActivityResultContracts.OpenMultipleDocuments()) { uris ->
        fileCb?.onReceiveValue(uris.toTypedArray()); fileCb = null
    }

    // « Imprimer un document » : choix de PDF / images puis fenêtre d'impression d'Android
    private val pickDocs = registerForActivityResult(ActivityResultContracts.OpenMultipleDocuments()) { uris ->
        if (uris.isNotEmpty()) printUris(uris, null)
    }

    private var afterPerms: ((Boolean) -> Unit)? = null
    private val askPerms = registerForActivityResult(ActivityResultContracts.RequestMultiplePermissions()) { res ->
        afterPerms?.invoke(res.values.all { it }); afterPerms = null
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        printer = Printer(applicationContext)
        niimbot = Niimbot(applicationContext)
        niimbot.onState = { on, batt -> js("window.__koaNiimState&&__koaNiimState($on,$batt)") }

        WindowCompat.setDecorFitsSystemWindows(window, false)
        val root = FrameLayout(this)
        web = WebView(this)
        root.addView(web, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
        root.setBackgroundColor(0xFF00071A.toInt())
        web.setBackgroundColor(0xFF00071A.toInt())
        setContentView(root)
        WindowCompat.getInsetsController(window, root).apply {
            isAppearanceLightStatusBars = false
            isAppearanceLightNavigationBars = false
        }
        ViewCompat.setOnApplyWindowInsetsListener(root) { v, ins ->
            val b = ins.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.ime() or WindowInsetsCompat.Type.displayCutout())
            v.setPadding(b.left, b.top, b.right, b.bottom)
            WindowInsetsCompat.CONSUMED
        }

        val assets = WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()
        web.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            @Suppress("DEPRECATION")
            databaseEnabled = true
            allowFileAccess = false
            allowContentAccess = true
        }
        web.addJavascriptInterface(Bridge(), "KoaNative")
        web.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(view: WebView, req: WebResourceRequest): WebResourceResponse? =
                assets.shouldInterceptRequest(req.url)
            override fun shouldOverrideUrlLoading(view: WebView, req: WebResourceRequest): Boolean {
                if (req.url.host == "appassets.androidplatform.net") return false
                runCatching { startActivity(Intent(Intent.ACTION_VIEW, req.url)) }
                return true
            }
            override fun onPageFinished(view: WebView, url: String) {
                pageReady = true
                deliverPending()
                update?.let { js("window.__koaUpdate&&__koaUpdate(${JSONObject.quote(it.version)})") }
            }
        }
        web.webChromeClient = object : WebChromeClient() {
            override fun onShowFileChooser(view: WebView, cb: ValueCallback<Array<Uri>>, params: FileChooserParams): Boolean {
                fileCb?.onReceiveValue(null)
                fileCb = cb
                return try { pickPdf.launch(arrayOf("application/pdf", "image/*")); true } catch (e: Exception) { fileCb = null; false }
            }
        }
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                web.evaluateJavascript("window.__koaBack?__koaBack():false") { r -> if (r != "true") finish() }
            }
        })

        if (savedInstanceState != null) web.restoreState(savedInstanceState)
        else web.loadUrl("https://appassets.androidplatform.net/assets/www/index.html")
        // Appli recréée par Android (savedInstanceState) : l'intention de départ a déjà été traitée
        if (savedInstanceState == null) handleIntent(intent)
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        web.saveState(outState)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        handleIntent(intent)
    }

    override fun onResume() {
        super.onResume()
        resumed = true
        pendingApk?.let { pendingApk = null; installNow(it); return }
        checkUpdate(false)
    }

    override fun onPause() {
        super.onPause()
        resumed = false
    }

    override fun onStop() {
        super.onStop()
        printer.releaseNow()   // l'imprimante redevient visible pour les autres appareils
        // La Niimbot reste connectée quand on passe sur une autre appli ; libérée à la fermeture de KoaLabel ou par « Libérer »
    }

    override fun onDestroy() {
        niimbot.releaseNow()
        super.onDestroy()
    }

    private fun js(code: String) = runOnUiThread { web.evaluateJavascript(code, null) }
    private fun toast(t: String) = runOnUiThread { Toast.makeText(this, t, Toast.LENGTH_LONG).show() }

    /* ---------- PDF reçus (Partager / Ouvrir avec) ---------- */
    private fun handleIntent(i: Intent?) {
        i ?: return
        // Rouverte depuis les applis récentes : Android renvoie le dernier partage reçu.
        // Sans ce filtre, l'ancien bordereau était réimporté… et réimprimé avec l'impression automatique.
        if ((i.flags and Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0) return
        val uris = mutableListOf<Uri>()
        val link = if (i.action == Intent.ACTION_SEND && i.type?.startsWith("text/") == true)
            Regex("https?://\\S+").find(i.getStringExtra(Intent.EXTRA_TEXT) ?: "")?.value else null
        if (link != null) {
            i.action = Intent.ACTION_MAIN
            fetchLink(link)
            return
        }
        if (i.action == Intent.ACTION_SEND && i.type?.startsWith("text/") == true) {
            toast("Aucun lien dans ce partage"); return
        }
        when (i.action) {
            Intent.ACTION_SEND -> {
                @Suppress("DEPRECATION")
                val u = if (Build.VERSION.SDK_INT >= 33) i.getParcelableExtra(Intent.EXTRA_STREAM, Uri::class.java)
                        else i.getParcelableExtra(Intent.EXTRA_STREAM) as? Uri
                if (u != null) uris += u
            }
            Intent.ACTION_SEND_MULTIPLE -> {
                @Suppress("DEPRECATION")
                val l = if (Build.VERSION.SDK_INT >= 33) i.getParcelableArrayListExtra(Intent.EXTRA_STREAM, Uri::class.java)
                        else i.getParcelableArrayListExtra<Uri>(Intent.EXTRA_STREAM)
                if (l != null) uris += l
            }
            Intent.ACTION_VIEW -> i.data?.let { uris += it }
        }
        if (uris.isEmpty()) return
        i.action = Intent.ACTION_MAIN   // ne pas réimporter au retour dans l'appli
        if (i.component?.className?.endsWith(".PrintDocs") == true) { printUris(uris, i.type); return }
        thread {
            for (u in uris) runCatching {
                var bytes = contentResolver.openInputStream(u)!!.use { it.readBytes() }
                var mime = sniff(bytes) ?: contentResolver.getType(u) ?: i.type ?: "application/pdf"
                var name = if (mime.startsWith("image/")) "image" else "bordereau.pdf"
                contentResolver.query(u, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { c ->
                    if (c.moveToFirst() && !c.isNull(0)) name = c.getString(0)
                }
                if (mime.startsWith("image/")) prepareImage(bytes, mime).let { bytes = it.first; mime = it.second }
                addPending(name, mime, bytes)
            }.onFailure { toast("Impossible de lire ce fichier") }
            runOnUiThread { deliverPending() }
        }
    }

    /** Lien partagé (bordereau ouvert dans Chrome) : on télécharge le PDF. */
    private fun fetchLink(link: String) {
        toast("Téléchargement…")
        thread {
            val host = runCatching { Uri.parse(link).host }.getOrNull() ?: "?"
            try {
                var url = java.net.URL(link)
                var c: java.net.HttpURLConnection
                var hops = 0
                while (true) {   // suit les redirections, y compris http → https
                    c = url.openConnection() as java.net.HttpURLConnection
                    c.instanceFollowRedirects = false
                    c.connectTimeout = 15000; c.readTimeout = 30000
                    c.setRequestProperty("User-Agent", "Mozilla/5.0 (Linux; Android) KoaLabel")
                    val code = c.responseCode
                    if (code in 300..399 && hops++ < 8) {
                        val loc = c.getHeaderField("Location") ?: break
                        url = java.net.URL(url, loc); c.disconnect(); continue
                    }
                    if (code != 200) throw IllegalStateException("HTTP $code")
                    break
                }
                var bytes = c.inputStream.use { it.readBytes() }
                c.disconnect()
                var mime = sniff(bytes) ?: throw IllegalStateException("ni PDF ni image")
                var name = url.path.substringAfterLast('/').substringBefore('?')
                if (mime == "application/pdf") { if (!name.lowercase().endsWith(".pdf")) name = "bordereau.pdf" }
                else { if (name.isBlank()) name = "image"; prepareImage(bytes, mime).let { bytes = it.first; mime = it.second } }
                addPending(name, mime, bytes)
                runOnUiThread { deliverPending() }
            } catch (e: Exception) {
                toast("Bordereau non récupéré ($host : ${e.message}). Télécharge-le puis partage le fichier.")
            }
        }
    }

    private fun addPending(name: String, mime: String, bytes: ByteArray) {
        synchronized(pending) {
            pending += JSONObject().put("name", name).put("type", mime).put("b64", Base64.encodeToString(bytes, Base64.NO_WRAP))
        }
    }

    /** Type réel d'après les premiers octets (PDF, PNG, JPEG, GIF, WEBP) ; null si inconnu. */
    private fun sniff(b: ByteArray): String? {
        fun at(i: Int, s: String) = b.size >= i + s.length && String(b, i, s.length, Charsets.ISO_8859_1) == s
        return when {
            at(0, "%PDF-") -> "application/pdf"
            b.size > 3 && b[0] == 0x89.toByte() && at(1, "PNG") -> "image/png"
            b.size > 2 && b[0] == 0xFF.toByte() && b[1] == 0xD8.toByte() -> "image/jpeg"
            at(0, "GIF8") -> "image/gif"
            at(0, "RIFF") && at(8, "WEBP") -> "image/webp"
            else -> null
        }
    }

    /**
     * Image libre : la page ne lit que PNG/JPEG/WEBP/GIF/BMP et n'a pas besoin de plus de 2400 px
     * (l'étiquette fait 800 × 1200 points). Les photos HEIC ou très grandes sont décodées ici,
     * remises à l'endroit (EXIF) et réduites.
     */
    // Lit les fichiers puis ouvre la fenêtre d'impression d'Android (imprimante Wi-Fi : Epson…)
    private fun printUris(uris: List<Uri>, type: String?) {
        thread {
            val docs = mutableListOf<DocPrint.Doc>()
            for (u in uris) runCatching {
                val bytes = contentResolver.openInputStream(u)!!.use { it.readBytes() }
                val mime = sniff(bytes) ?: contentResolver.getType(u) ?: type ?: ""
                var name = "document"
                contentResolver.query(u, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { c ->
                    if (c.moveToFirst() && !c.isNull(0)) name = c.getString(0)
                }
                if (mime == "application/pdf" || mime.startsWith("image/")) docs += DocPrint.Doc(name, mime, bytes)
            }
            if (docs.isEmpty()) { toast("Seuls les PDF et les images s'impriment"); return@thread }
            runOnUiThread {
                runCatching { DocPrint.print(this, docs) }.onFailure { toast("Impression impossible : ${it.message}") }
            }
        }
    }

    private fun prepareImage(bytes: ByteArray, mime: String): Pair<ByteArray, String> {
        val max = 2400
        val o = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        BitmapFactory.decodeByteArray(bytes, 0, bytes.size, o)
        val w = o.outWidth; val h = o.outHeight
        val readable = mime in setOf("image/png", "image/jpeg", "image/webp", "image/gif", "image/bmp")
        if (readable && w > 0 && maxOf(w, h) <= max) return bytes to mime
        if (w <= 0) return bytes to mime
        var sample = 1
        while (maxOf(w, h) / (sample * 2) >= max) sample *= 2
        var bmp = BitmapFactory.decodeByteArray(bytes, 0, bytes.size, BitmapFactory.Options().apply { inSampleSize = sample })
            ?: return bytes to mime
        val turn = runCatching {
            when (ExifInterface(ByteArrayInputStream(bytes)).getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL)) {
                ExifInterface.ORIENTATION_ROTATE_90 -> 90f
                ExifInterface.ORIENTATION_ROTATE_180 -> 180f
                ExifInterface.ORIENTATION_ROTATE_270 -> 270f
                else -> 0f
            }
        }.getOrDefault(0f)
        val k = minOf(1f, max.toFloat() / maxOf(bmp.width, bmp.height))
        if (k < 1f || turn != 0f) {
            val m = Matrix().apply { postScale(k, k); postRotate(turn) }
            bmp = Bitmap.createBitmap(bmp, 0, 0, bmp.width, bmp.height, m, true)
        }
        val png = bmp.hasAlpha()
        val out = ByteArrayOutputStream()
        bmp.compress(if (png) Bitmap.CompressFormat.PNG else Bitmap.CompressFormat.JPEG, 92, out)
        return out.toByteArray() to (if (png) "image/png" else "image/jpeg")
    }

    private fun deliverPending() {
        if (!pageReady) return
        if (synchronized(pending) { pending.isNotEmpty() }) web.evaluateJavascript("window.__koaPending&&__koaPending()", null)
    }

    /* ---------- Bluetooth ---------- */
    private fun withBluetooth(go: (Boolean) -> Unit) {
        val perms = if (Build.VERSION.SDK_INT >= 31) arrayOf(Manifest.permission.BLUETOOTH_SCAN, Manifest.permission.BLUETOOTH_CONNECT)
                    else arrayOf(Manifest.permission.ACCESS_FINE_LOCATION)
        if (perms.all { ContextCompat.checkSelfPermission(this, it) == PackageManager.PERMISSION_GRANTED }) { go(true); return }
        afterPerms = go
        askPerms.launch(perms)
    }

    /* ---------- Mises à jour ---------- */
    private fun checkUpdate(manual: Boolean) {
        val now = System.currentTimeMillis()
        if (!manual && now - lastCheck < 10 * 60 * 1000) return
        lastCheck = now
        thread {
            val r = runCatching { Updater.check() }
            r.onSuccess { info ->
                if (info != null) {
                    update = info
                    if (pageReady) js("window.__koaUpdate&&__koaUpdate(${JSONObject.quote(info.version)})")
                } else if (manual) toast("KoaLabel est à jour (${BuildConfig.VERSION_NAME})")
            }.onFailure { if (manual) toast("Vérification impossible, vérifie ta connexion") }
        }
    }

    private var resumed = false
    private var pendingApk: File? = null

    private fun installNow(f: File) = runCatching { Updater.install(this, f) }.onFailure { toast("Installation impossible") }

    private fun installUpdate() {
        val info = update ?: run { checkUpdate(true); return }
        if (downloading) return
        if (!Updater.canInstall(this)) {
            toast("Autorise KoaLabel à installer des applis, puis reviens appuyer sur Installer")
            Updater.askInstallPermission(this)
            return
        }
        downloading = true
        js("window.__koaUpdProgress&&__koaUpdProgress(0)")
        thread {
            val f = runCatching { Updater.download(this, info.url) { p -> js("window.__koaUpdProgress&&__koaUpdProgress($p)") } }.getOrNull()
            downloading = false
            js("window.__koaUpdProgress&&__koaUpdProgress(-1)")
            if (f == null) toast("Téléchargement impossible, vérifie ta connexion")
            // Appli quittée pendant le téléchargement : Android interdit d'ouvrir l'installation en arrière-plan,
            // on la garde pour le retour dans l'appli
            else runOnUiThread { if (resumed) installNow(f) else pendingApk = f }
        }
    }

    /* ---------- Fichiers ---------- */
    private fun shareFile(bytes: ByteArray, name: String) {
        val dir = File(cacheDir, "share").apply { mkdirs(); listFiles()?.forEach { it.delete() } }
        val f = File(dir, name.replace(Regex("[\\\\/:*?\"<>|]"), "_"))
        f.writeBytes(bytes)
        val uri = FileProvider.getUriForFile(this, "$packageName.files", f)
        val send = Intent(Intent.ACTION_SEND).setType("application/pdf").putExtra(Intent.EXTRA_STREAM, uri)
            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        startActivity(Intent.createChooser(send, null))
    }

    private fun saveFile(bytes: ByteArray, name: String, mime: String = "application/pdf", tell: Boolean = true) {
        try {
            if (Build.VERSION.SDK_INT >= 29) {
                val v = ContentValues().apply {
                    put(MediaStore.Downloads.DISPLAY_NAME, name)
                    put(MediaStore.Downloads.MIME_TYPE, mime)
                }
                val uri = contentResolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, v)!!
                contentResolver.openOutputStream(uri)!!.use { it.write(bytes) }
            } else {
                @Suppress("DEPRECATION")
                val dir = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS).apply { mkdirs() }
                File(dir, name).writeBytes(bytes)
            }
            if (tell) toast("Enregistré dans Téléchargements")
        } catch (e: Exception) {
            toast("Enregistrement impossible")
        }
    }

    /* ---------- Pont appelé par la page ---------- */
    inner class Bridge {
        @JavascriptInterface
        fun print(id: Int, b64: String) {
            val job = Base64.decode(b64, Base64.DEFAULT)
            runOnUiThread {
                withBluetooth { ok ->
                    if (!ok) { js("__koaPrintDone($id, ${JSONObject.quote("autorisation Bluetooth refusée")})"); return@withBluetooth }
                    printer.print(job) { err ->
                        js("__koaPrintDone($id, ${if (err == null) "null" else JSONObject.quote(err)})")
                    }
                }
            }
        }

        /** Petite étiquette Niimbot D110 : lignes déjà dans le sens de l'imprimante (1 = noir). */
        @JavascriptInterface
        fun niimPrint(id: Int, b64: String, rows: Int, cols: Int, copies: Int, density: Int) {
            val bits = Base64.decode(b64, Base64.DEFAULT)
            runOnUiThread {
                withBluetooth { ok ->
                    if (!ok) { js("__koaNiimDone($id, ${JSONObject.quote("autorisation Bluetooth refusée")})"); return@withBluetooth }
                    niimbot.print(bits, rows, cols, copies, density) { err ->
                        js("__koaNiimDone($id, ${if (err == null) "null" else JSONObject.quote(err)})")
                    }
                }
            }
        }

        @JavascriptInterface
        fun niimConnected(): Boolean = niimbot.isConnected()

        @JavascriptInterface
        fun niimBattery(): Int = niimbot.battery

        @JavascriptInterface
        fun niimRefresh() = niimbot.refresh()

        @JavascriptInterface
        fun niimRelease() = niimbot.releaseNow { ok -> if (!ok) toast("Impression en cours, attends qu'elle se termine") }

        @JavascriptInterface
        fun share(b64: String, name: String) {
            val bytes = Base64.decode(b64, Base64.DEFAULT)
            runOnUiThread { runCatching { shareFile(bytes, name) }.onFailure { toast("Partage impossible") } }
        }

        @JavascriptInterface
        fun save(b64: String, name: String) {
            val bytes = Base64.decode(b64, Base64.DEFAULT)
            if (Build.VERSION.SDK_INT < 29 &&
                ContextCompat.checkSelfPermission(this@MainActivity, Manifest.permission.WRITE_EXTERNAL_STORAGE) != PackageManager.PERMISSION_GRANTED) {
                runOnUiThread {
                    afterPerms = { ok -> if (ok) thread { saveFile(bytes, name) } else toast("Autorisation refusée") }
                    askPerms.launch(arrayOf(Manifest.permission.WRITE_EXTERNAL_STORAGE))
                }
                return
            }
            thread { saveFile(bytes, name) }
        }

        @JavascriptInterface
        fun takePending(): String {
            val list = synchronized(pending) { val l = pending.toList(); pending.clear(); l }
            return if (list.isEmpty()) "" else JSONArray(list).toString()
        }

        @JavascriptInterface
        fun scanProbe(id: Int, ip: String) {
            thread {
                val r = ScanProbe.run(this@MainActivity, ip)
                js("window.__koaScanProbe && __koaScanProbe($id, ${JSONObject.quote(r)})")
            }
        }

        @JavascriptInterface
        fun copyText(t: String) = runOnUiThread {
            val cm = getSystemService(CLIPBOARD_SERVICE) as android.content.ClipboardManager
            cm.setPrimaryClip(android.content.ClipData.newPlainText("KoaLabel", t))
        }

        // Page scannée en JPEG ; le message n'apparaît qu'après la dernière
        @JavascriptInterface
        fun saveImage(b64: String, name: String, last: Boolean) {
            val bytes = Base64.decode(b64, Base64.DEFAULT)
            if (Build.VERSION.SDK_INT < 29 &&
                ContextCompat.checkSelfPermission(this@MainActivity, Manifest.permission.WRITE_EXTERNAL_STORAGE) != PackageManager.PERMISSION_GRANTED) {
                if (last) runOnUiThread {
                    afterPerms = { ok -> toast(if (ok) "Autorisation donnée : touche à nouveau Enregistrer image" else "Autorisation refusée") }
                    askPerms.launch(arrayOf(Manifest.permission.WRITE_EXTERNAL_STORAGE))
                }
                return
            }
            saveFile(bytes, name, "image/jpeg", last)
        }

        // Scan (eSCL) : une page → JPEG en base64 ; impression du PDF
        @JavascriptInterface
        fun scanPage(id: Int, color: Boolean, dpi: Int) = scanArea(id, color, dpi, 210, 297)

        @JavascriptInterface
        fun scanArea(id: Int, color: Boolean, dpi: Int, wMm: Int, hMm: Int) {
            thread {
                try {
                    val (jpg, d) = ScanEscl.scan(this@MainActivity, color, dpi, wMm, hMm)
                    js("__koaScan($id, null, ${JSONObject.quote(Base64.encodeToString(jpg, Base64.NO_WRAP))}, $d)")
                } catch (e: Exception) {
                    if (e !is ScanEscl.Fail) ScanEscl.forget(this@MainActivity)   // adresse changée ? on recherchera au prochain scan
                    val msg = if (e is ScanEscl.Fail) e.message ?: "Scan impossible" else "Scan impossible : ${e.javaClass.simpleName} ${e.message ?: ""}"
                    js("__koaScan($id, ${JSONObject.quote(msg)}, null, 0)")
                }
            }
        }

        @JavascriptInterface
        fun printDoc(b64: String, name: String, color: Boolean) {
            val bytes = Base64.decode(b64, Base64.DEFAULT)
            runOnUiThread {
                runCatching { DocPrint.print(this@MainActivity, listOf(DocPrint.Doc(name, "application/pdf", bytes)), color) }
                    .onFailure { toast("Impression impossible : ${it.message}") }
            }
        }

        @JavascriptInterface
        fun printDocs() = runOnUiThread { pickDocs.launch(arrayOf("application/pdf", "image/*")) }

        @JavascriptInterface
        fun checkUpdate() = this@MainActivity.checkUpdate(true)

        @JavascriptInterface
        fun installUpdate() = runOnUiThread { this@MainActivity.installUpdate() }

        @JavascriptInterface
        fun version(): String = BuildConfig.VERSION_NAME

        /** Koalacolis installé ? */
        @JavascriptInterface
        fun hasKoalacolis(): Boolean = runCatching { packageManager.getPackageInfo("com.koala.colis", 0); true }.getOrDefault(false)

        /**
         * Transmet l'envoi à Koalacolis, qui l'ajoute sans s'ouvrir, et attend son accusé de réception.
         * Renvoie « ok » si Koalacolis a confirmé, sinon « non ». Koalacolis antérieur à 1.23 : simple diffusion, « non ».
         */
        @JavascriptInterface
        fun koalacolis(n: String, carrier: String, cp: String, name: String): String {
            val extras = android.os.Bundle().apply {
                putString("n", n); putString("transporteur", carrier); putString("cp", cp); putString("nom", name)
            }
            val ok = runCatching {
                contentResolver.call(android.net.Uri.parse("content://com.koala.colis.envois"), "ajout", null, extras)?.getString("id") != null
            }.getOrDefault(false)
            if (ok) return "ok"
            runCatching {
                sendBroadcast(
                    android.content.Intent("com.koala.colis.AJOUT_ENVOI").setPackage("com.koala.colis")
                        .addFlags(android.content.Intent.FLAG_INCLUDE_STOPPED_PACKAGES)
                        .putExtra("n", n).putExtra("transporteur", carrier).putExtra("cp", cp).putExtra("nom", name)
                )
            }
            return "non"
        }
    }
}
