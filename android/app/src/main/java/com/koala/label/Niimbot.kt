package com.koala.label

import android.annotation.SuppressLint
import android.bluetooth.BluetoothAdapter
import android.bluetooth.BluetoothDevice
import android.bluetooth.BluetoothGatt
import android.bluetooth.BluetoothGattCallback
import android.bluetooth.BluetoothGattCharacteristic
import android.bluetooth.BluetoothGattDescriptor
import android.bluetooth.BluetoothManager
import android.bluetooth.BluetoothProfile
import android.bluetooth.le.ScanCallback
import android.bluetooth.le.ScanResult
import android.bluetooth.le.ScanSettings
import android.content.Context
import android.os.Build
import android.os.Handler
import android.os.Looper
import java.io.ByteArrayOutputStream
import java.util.UUID
import java.util.concurrent.Executors
import java.util.concurrent.LinkedBlockingQueue
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicReference

/**
 * Niimbot D110 (petites étiquettes) en Bluetooth basse consommation.
 *
 * Protocole repris de NiimBlue / niimbluelib (MultiMote, licence MIT), tâche d'impression « D110 » :
 *   paquet = 55 55 | commande | longueur | données | somme (XOR de commande, longueur, données) | AA AA
 *   Connect → SetDensity → SetLabelType → PrintStart → PrintClear → PageStart → SetPageSize(lignes, colonnes)
 *   → PrintQuantity → lignes d'image (sans réponse) → PageEnd → PrintStatus (jusqu'à la fin) → PrintEnd
 * Image : une ligne = 96 points en travers de la tête (12 octets), 1 = noir, bit de poids fort à gauche.
 * Contrairement à la Polono (partagée), la Niimbot reste connectée tant que KoaLabel est ouverte :
 * elle est libérée quand on quitte l'appli, ou à la main (bouton « Libérer »).
 */
@SuppressLint("MissingPermission")
class Niimbot(private val ctx: Context) {
    private val svcId = UUID.fromString("e7810a71-73ae-499d-8c15-faa9aef0c3f2")
    private val cccd = UUID.fromString("00002902-0000-1000-8000-00805f9b34fb")
    private val prefs = ctx.getSharedPreferences("niimbot", Context.MODE_PRIVATE)
    private val worker = Executors.newSingleThreadExecutor()
    private val main = Handler(Looper.getMainLooper())

    private var gatt: BluetoothGatt? = null
    private var chr: BluetoothGattCharacteristic? = null
    @Volatile private var printing = false
    @Volatile private var linkLost = false          // imprimante éteinte ou hors de portée depuis la dernière impression
    /** Niveau de batterie en % (-1 = inconnu), lu à chaque impression ou à la demande. */
    @Volatile var battery = -1
    /** Prévenu (fil principal) à chaque connexion / déconnexion / lecture de batterie, pour l'affichage. */
    var onState: ((Boolean, Int) -> Unit)? = null
    fun isConnected() = gatt != null && chr != null && !linkLost
    private val events = LinkedBlockingQueue<Pair<String, Int>>()
    private val packets = LinkedBlockingQueue<Pair<Int, ByteArray>>()   // réponses reçues (commande, données)
    private val rx = ByteArrayOutputStream()

    private fun notifyState() { val c = isConnected(); val b = battery; main.post { onState?.invoke(c, b) } }

    /** Batterie (PrinterInfo 10 → réponse 0x4A, comme niimbluelib : 0 à 4 = quarts, sinon %). Silencieux si pas de réponse. */
    private fun readBattery() {
        battery = runCatching {
            val d = cmd(0x40, byteArrayOf(10), setOf(0x4A), "batterie", 1500)
            if (d.isEmpty()) -1 else (d[0].toInt() and 0xff).let { if (it <= 4) it * 25 else it.coerceAtMost(100) }
        }.getOrDefault(-1)
    }

    /** Relit la batterie si la Niimbot est déjà connectée à ce téléphone (ne la prend jamais à quelqu'un d'autre). */
    fun refresh() {
        worker.execute {
            if (isConnected() && !printing) readBattery()
            notifyState()
        }
    }

    private val callback = object : BluetoothGattCallback() {
        override fun onConnectionStateChange(g: BluetoothGatt, status: Int, newState: Int) {
            if (newState == BluetoothProfile.STATE_CONNECTED && status == BluetoothGatt.GATT_SUCCESS) events.offer("connected" to 0)
            else if (newState == BluetoothProfile.STATE_DISCONNECTED) {
                events.offer("disconnected" to status)
                if (g === gatt) { linkLost = true; notifyState() }
            }
        }
        override fun onMtuChanged(g: BluetoothGatt, value: Int, status: Int) { events.offer("mtu" to status) }
        override fun onServicesDiscovered(g: BluetoothGatt, status: Int) { events.offer("services" to status) }
        override fun onCharacteristicWrite(g: BluetoothGatt, c: BluetoothGattCharacteristic, status: Int) { events.offer("write" to status) }
        override fun onDescriptorWrite(g: BluetoothGatt, d: BluetoothGattDescriptor, status: Int) { events.offer("desc" to status) }
        override fun onCharacteristicChanged(g: BluetoothGatt, c: BluetoothGattCharacteristic, value: ByteArray) { received(value) }
        @Deprecated("Android 12 et avant")
        override fun onCharacteristicChanged(g: BluetoothGatt, c: BluetoothGattCharacteristic) {
            @Suppress("DEPRECATION")
            if (Build.VERSION.SDK_INT < 33) received(c.value ?: ByteArray(0))
        }
    }

    /**
     * Imprime [copies] exemplaires d'une image déjà dans le sens de l'imprimante :
     * [rows] lignes de [cols] points, [cols]/8 octets par ligne, 1 = noir.
     */
    fun print(bits: ByteArray, rows: Int, cols: Int, copies: Int, density: Int, done: (String?) -> Unit) {
        worker.execute {
            printing = true
            var started = false
            val err = try {
                connect()
                cmd(0xC1, byteArrayOf(1), setOf(0xC2), "connexion")
                cmd(0x21, byteArrayOf(density.coerceIn(1, 3).toByte()), setOf(0x31), "densité")
                cmd(0x23, byteArrayOf(1), setOf(0x33), "type d'étiquette")
                cmd(0x01, byteArrayOf(1), setOf(0x02), "début d'impression")
                started = true
                cmd(0x20, byteArrayOf(1), setOf(0x30), "effacement")
                cmd(0x03, byteArrayOf(1), setOf(0x04), "début de page")
                cmd(0x13, u16(rows) + u16(cols), setOf(0x14), "taille de page")
                cmd(0x15, u16(copies), setOf(0x16), "nombre d'exemplaires")
                sendRows(bits, rows, cols)
                cmd(0xE3, byteArrayOf(1), setOf(0xE4), "fin de page", 10000)
                waitPrinted(copies)
                cmd(0xF3, byteArrayOf(1), setOf(0xF4), "fin d'impression")
                started = false
                readBattery()
                null
            } catch (e: Exception) {
                if (started) runCatching { cmd(0xF3, byteArrayOf(1), setOf(0xF4), "fin d'impression") }
                close()
                e.message ?: "erreur inconnue"
            } finally {
                printing = false
            }
            notifyState()
            main.post { done(err) }
        }
    }

    /** Libère l'imprimante (appli quittée, ou bouton « Libérer ») ; [done] reçoit false si une impression est en cours. */
    fun releaseNow(done: ((Boolean) -> Unit)? = null) {
        worker.execute {
            val ok = !printing
            if (ok) close()
            notifyState()
            main.post { done?.invoke(ok) }
        }
    }

    /* ---------- Lignes d'image ---------- */
    private fun sendRows(bits: ByteArray, rows: Int, cols: Int) {
        val bpr = cols / 8
        var r = 0
        while (r < rows) {
            val line = bits.copyOfRange(r * bpr, (r + 1) * bpr)
            var rep = 1
            while (r + rep < rows && rep < 255 && bits.copyOfRange((r + rep) * bpr, (r + rep + 1) * bpr).contentEquals(line)) rep++
            if (line.all { it.toInt() == 0 }) {
                oneWay(0x84, u16(r) + byteArrayOf(rep.toByte()))                       // ligne(s) vide(s)
            } else {
                oneWay(0x85, u16(r) + counts(line, cols) + byteArrayOf(rep.toByte()) + line)   // ligne de points
            }
            r += rep
        }
    }

    /** Nombre de points noirs, en 3 parts de la tête si la ligne y tient, sinon le total (comme niimbluelib). */
    private fun counts(line: ByteArray, head: Int): ByteArray {
        val chunk = head / 8 / 3
        var total = 0
        val parts = IntArray(3)
        val split = line.size <= chunk * 3
        line.forEachIndexed { i, b ->
            val n = Integer.bitCount(b.toInt() and 0xff)
            total += n
            if (split && chunk > 0) parts[minOf(2, i / chunk)] += n
        }
        return if (split) byteArrayOf(parts[0].toByte(), parts[1].toByte(), parts[2].toByte())
               else byteArrayOf(0, (total and 0xff).toByte(), ((total shr 8) and 0xff).toByte())
    }

    /** Attend que l'imprimante annonce avoir fini les [copies] étiquettes. */
    private fun waitPrinted(copies: Int) {
        val end = System.currentTimeMillis() + 20000L * copies.coerceAtLeast(1)
        while (System.currentTimeMillis() < end) {
            Thread.sleep(300)
            val d = cmd(0xA3, byteArrayOf(1), setOf(0xB3), "état d'impression", 5000)
            // réponse de 10 octets : page (2), avancement (2), 2 octets, code d'erreur (comme niimbluelib)
            if (d.size >= 10 && d[6].toInt() != 0) throw IllegalStateException(printError(d[6].toInt() and 0xff))
            val page = if (d.size >= 2) ((d[0].toInt() and 0xff) shl 8) or (d[1].toInt() and 0xff) else 0
            if (page >= copies) return
        }
        throw IllegalStateException("l'impression ne se termine pas")
    }

    private fun printError(code: Int) = when (code) {
        1 -> "capot ouvert. Referme-le, puis réessaie"
        2 -> "plus d'étiquettes. Remets un rouleau, puis réessaie"
        3 -> "batterie faible. Recharge l'imprimante"
        5 -> "impression annulée sur l'imprimante"
        6 -> "données refusées par l'imprimante"
        7 -> "imprimante trop chaude. Attends un peu"
        8 -> "étiquette mal sortie. Vérifie le rouleau"
        9 -> "imprimante occupée. Réessaie dans un instant"
        16 -> "rouleau non reconnu"
        else -> "erreur de l'imprimante (code $code)"
    }

    /* ---------- Paquets ---------- */
    private fun u16(n: Int) = byteArrayOf(((n shr 8) and 0xff).toByte(), (n and 0xff).toByte())

    private fun packet(command: Int, data: ByteArray): ByteArray {
        var sum = command xor data.size
        for (b in data) sum = sum xor (b.toInt() and 0xff)
        val p = byteArrayOf(0x55, 0x55, command.toByte(), data.size.toByte()) + data + byteArrayOf(sum.toByte(), 0xAA.toByte(), 0xAA.toByte())
        return if (command == 0xC1) byteArrayOf(3) + p else p    // la commande de connexion commence par 03
    }

    /** Envoie une commande et attend sa réponse ; renvoie les données de la réponse. */
    private fun cmd(command: Int, data: ByteArray, answers: Set<Int>, what: String, timeout: Long = 2000): ByteArray {
        packets.clear()
        write(packet(command, data))
        val end = System.currentTimeMillis() + timeout
        while (true) {
            val left = end - System.currentTimeMillis()
            if (left <= 0) throw IllegalStateException("l'imprimante ne répond pas ($what)")
            val (c, d) = packets.poll(left, TimeUnit.MILLISECONDS) ?: throw IllegalStateException("l'imprimante ne répond pas ($what)")
            if (c in answers) return d
            if (c == 0xDB) throw IllegalStateException(printError(if (d.isNotEmpty()) d[0].toInt() and 0xff else -1))
            if (c == 0x00) throw IllegalStateException("commande refusée par l'imprimante ($what)")
        }
    }

    private fun oneWay(command: Int, data: ByteArray) = write(packet(command, data))

    @Suppress("DEPRECATION")
    private fun write(p: ByteArray) {
        val g = gatt ?: throw IllegalStateException("non connectée")
        val c = chr ?: throw IllegalStateException("non connectée")
        Thread.sleep(10)   // même pause que niimbluelib entre deux paquets
        var tries = 0
        while (true) {
            val ok = if (Build.VERSION.SDK_INT >= 33)
                g.writeCharacteristic(c, p, BluetoothGattCharacteristic.WRITE_TYPE_NO_RESPONSE) == BluetoothGatt.GATT_SUCCESS
            else { c.writeType = BluetoothGattCharacteristic.WRITE_TYPE_NO_RESPONSE; c.value = p; g.writeCharacteristic(c) }
            if (ok) break
            if (++tries > 400) throw IllegalStateException("envoi impossible")
            Thread.sleep(5)
        }
        await("write", 5000)
    }

    /** Réassemble les réponses (elles peuvent arriver en morceaux ou à plusieurs). */
    private fun received(v: ByteArray) {
        synchronized(rx) {
            rx.write(v)
            var buf = rx.toByteArray()
            while (true) {
                var s = -1
                for (i in 0 until buf.size - 1) if (buf[i] == 0x55.toByte() && buf[i + 1] == 0x55.toByte()) { s = i; break }
                if (s < 0) { buf = ByteArray(0); break }
                if (buf.size < s + 4) { buf = buf.copyOfRange(s, buf.size); break }
                val len = buf[s + 3].toInt() and 0xff
                val total = len + 7
                if (buf.size < s + total) { buf = buf.copyOfRange(s, buf.size); break }
                val c = buf[s + 2].toInt() and 0xff
                val data = buf.copyOfRange(s + 4, s + 4 + len)
                if (buf[s + total - 2] == 0xAA.toByte() && buf[s + total - 1] == 0xAA.toByte()) packets.offer(c to data)
                buf = buf.copyOfRange(s + total, buf.size)
            }
            rx.reset(); rx.write(buf)
        }
    }

    /* ---------- Connexion ---------- */
    private fun await(type: String, ms: Long): Int {
        val end = System.currentTimeMillis() + ms
        while (true) {
            val left = end - System.currentTimeMillis()
            if (left <= 0) throw IllegalStateException("timeout")
            val e = events.poll(left, TimeUnit.MILLISECONDS) ?: throw IllegalStateException("timeout")
            if (e.first == type) return e.second
            if (e.first == "disconnected") throw IllegalStateException("disconnected")
        }
    }

    private fun connect() {
        if (gatt != null && chr != null && !linkLost) return
        if (linkLost) close()   // liaison perdue (imprimante éteinte…) : on repart de zéro
        val adapter = (ctx.getSystemService(Context.BLUETOOTH_SERVICE) as BluetoothManager).adapter
            ?: throw IllegalStateException("Bluetooth indisponible sur cet appareil")
        if (!adapter.isEnabled) throw IllegalStateException("active le Bluetooth puis réessaie")
        val saved = prefs.getString("addr", null)
        if (saved != null && runCatching { open(adapter.getRemoteDevice(saved)) }.isSuccess) return
        val dev = scan(adapter)
            ?: throw IllegalStateException("Niimbot introuvable : allume-la (appui long), et ferme l'appli Niimbot si elle est connectée")
        try { open(dev) } catch (e: Exception) {
            throw IllegalStateException("connexion à la Niimbot impossible. Éteins-la et rallume-la, puis réessaie")
        }
        prefs.edit().putString("addr", dev.address).apply()
    }

    @Suppress("DEPRECATION")
    private fun open(dev: BluetoothDevice) {
        close()
        events.clear()
        val g = dev.connectGatt(ctx, false, callback, BluetoothDevice.TRANSPORT_LE)
        gatt = g
        await("connected", 7000)
        g.requestConnectionPriority(BluetoothGatt.CONNECTION_PRIORITY_HIGH)
        if (g.requestMtu(247)) runCatching { await("mtu", 3000) }
        if (!g.discoverServices()) throw IllegalStateException("services")
        if (await("services", 8000) != BluetoothGatt.GATT_SUCCESS) throw IllegalStateException("services")
        // canal qui sait à la fois notifier et recevoir sans accusé (comme niimbluelib)
        val c = g.getService(svcId)?.characteristics?.firstOrNull {
            (it.properties and BluetoothGattCharacteristic.PROPERTY_NOTIFY) != 0 &&
            (it.properties and BluetoothGattCharacteristic.PROPERTY_WRITE_NO_RESPONSE) != 0
        } ?: g.services.flatMap { it.characteristics }.firstOrNull {
            (it.properties and BluetoothGattCharacteristic.PROPERTY_NOTIFY) != 0 &&
            (it.properties and BluetoothGattCharacteristic.PROPERTY_WRITE_NO_RESPONSE) != 0
        } ?: throw IllegalStateException("canal d'impression absent")
        g.setCharacteristicNotification(c, true)
        val d = c.getDescriptor(cccd) ?: throw IllegalStateException("réponses indisponibles")
        val v = BluetoothGattDescriptor.ENABLE_NOTIFICATION_VALUE
        val ok = if (Build.VERSION.SDK_INT >= 33) g.writeDescriptor(d, v) == BluetoothGatt.GATT_SUCCESS else { d.value = v; g.writeDescriptor(d) }
        if (!ok) throw IllegalStateException("réponses indisponibles")
        await("desc", 3000)
        synchronized(rx) { rx.reset() }
        chr = c
        linkLost = false
    }

    private fun scan(adapter: BluetoothAdapter): BluetoothDevice? {
        val scanner = adapter.bluetoothLeScanner ?: return null
        val found = AtomicReference<BluetoothDevice?>(null)
        val lock = Object()
        val cb = object : ScanCallback() {
            override fun onScanResult(type: Int, r: ScanResult) {
                val name = r.scanRecord?.deviceName ?: runCatching { r.device.name }.getOrNull() ?: return
                if (name.startsWith("D110", ignoreCase = true) && found.compareAndSet(null, r.device)) synchronized(lock) { lock.notifyAll() }
            }
        }
        scanner.startScan(null, ScanSettings.Builder().setScanMode(ScanSettings.SCAN_MODE_LOW_LATENCY).build(), cb)
        try { synchronized(lock) { if (found.get() == null) lock.wait(6000) } } finally { runCatching { scanner.stopScan(cb) } }
        return found.get()
    }

    /** Même fermeture que la Polono : on attend la vraie déconnexion avant de fermer. */
    private fun close() {
        chr = null
        val g = gatt ?: run { linkLost = false; return }
        gatt = null
        val lost = linkLost
        linkLost = false
        events.clear()
        runCatching { g.disconnect() }
        if (!lost) runCatching { await("disconnected", 3000) }   // déjà déconnectée : rien à attendre
        runCatching { g.close() }
    }
}
