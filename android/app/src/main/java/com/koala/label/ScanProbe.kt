package com.koala.label

import android.content.Context
import android.net.nsd.NsdManager
import android.net.nsd.NsdServiceInfo
import android.net.wifi.WifiManager
import java.net.DatagramPacket
import java.net.HttpURLConnection
import java.net.InetAddress
import java.net.InetSocketAddress
import java.net.MulticastSocket
import java.net.Socket
import java.net.URL
import java.util.UUID
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit

/** Test du scan : cherche l'imprimante sur le Wi-Fi et liste les façons de scanner qu'elle accepte.
 *  - eSCL (scan « universel » AirPrint / Mopria) : /eSCL/ScannerCapabilities
 *  - WSD (scan Windows) : réponse WS-Discovery de type ScanDeviceType
 *  - Epson réseau (ESC/I) : port 1865
 *  Ne modifie rien sur l'imprimante : uniquement des lectures. À lancer hors du fil principal. */
object ScanProbe {
    private val TYPES = listOf("_uscan._tcp", "_uscans._tcp", "_scanner._tcp", "_ipp._tcp", "_printer._tcp", "_pdl-datastream._tcp")

    fun run(ctx: Context, manualIp: String?): String {
        val out = StringBuilder("KoaLabel – test du scan\n")
        val wifi = ctx.applicationContext.getSystemService(Context.WIFI_SERVICE) as WifiManager
        val lock = wifi.createMulticastLock("koalabel-scan").apply { setReferenceCounted(false); acquire() }
        val ips = linkedSetOf<String>()
        try {
            manualIp?.trim()?.takeIf { it.isNotEmpty() }?.let { ips += it; out.append("Adresse donnée : $it\n") }
            // 1. Bonjour / mDNS
            out.append("\n— Annonces Wi-Fi (mDNS) —\n")
            val found = nsd(ctx)
            if (found.isEmpty()) out.append("aucune\n")
            for ((type, name, host, port, txt) in found) {
                out.append("$type  « $name »  $host:$port\n")
                if (txt.isNotEmpty()) out.append("   $txt\n")
                if (host.isNotEmpty()) ips += host
            }
            // 2. WS-Discovery (scan Windows)
            out.append("\n— WSD (Windows) —\n")
            val wsd = wsDiscovery()
            if (wsd.isEmpty()) out.append("aucune réponse\n")
            for ((ip, types, xaddrs) in wsd) {
                out.append("$ip  types: $types\n   adresses: $xaddrs\n")
                ips += ip
            }
            // 3. Chaque appareil trouvé
            if (ips.isEmpty()) out.append("\nAucun appareil trouvé. Vérifie que le téléphone est sur le même Wi-Fi que l'imprimante, ou donne son adresse IP.\n")
            for (ip in ips) {
                out.append("\n— Appareil $ip —\n")
                val open = listOf(80, 443, 631, 1865, 5357, 8080, 9100).filter { port(ip, it) }
                out.append("ports ouverts : ${open.joinToString().ifEmpty { "aucun" }}\n")
                if (80 in open) {
                    http("http://$ip/")?.let { (code, body) ->
                        val title = Regex("<title>(.*?)</title>", RegexOption.IGNORE_CASE).find(body)?.groupValues?.get(1)?.trim()
                        out.append("page web : $code ${title ?: ""}\n")
                    }
                    val es = http("http://$ip/eSCL/ScannerCapabilities")
                    out.append("eSCL : ${es?.first ?: "pas de réponse"}\n")
                    if (es != null && es.first == 200) out.append(es.second.take(1500) + "\n")
                }
                out.append("Epson ESC/I réseau (1865) : ${if (1865 in open) "OUI" else "non"}\n")
            }
        } catch (e: Exception) {
            out.append("\nErreur : ${e.javaClass.simpleName} ${e.message}\n")
        } finally { lock.release() }
        return out.toString()
    }

    private data class Svc(val type: String, val name: String, val host: String, val port: Int, val txt: String)

    private fun nsd(ctx: Context): List<Svc> {
        val nsd = ctx.getSystemService(Context.NSD_SERVICE) as NsdManager
        val seen = mutableListOf<NsdServiceInfo>()
        val listeners = TYPES.map { t ->
            object : NsdManager.DiscoveryListener {
                override fun onServiceFound(s: NsdServiceInfo) { synchronized(seen) { seen += s } }
                override fun onServiceLost(s: NsdServiceInfo) {}
                override fun onDiscoveryStarted(t: String) {}
                override fun onDiscoveryStopped(t: String) {}
                override fun onStartDiscoveryFailed(t: String, e: Int) {}
                override fun onStopDiscoveryFailed(t: String, e: Int) {}
            }.also { runCatching { nsd.discoverServices(t, NsdManager.PROTOCOL_DNS_SD, it) } }
        }
        Thread.sleep(6000)
        listeners.forEach { runCatching { nsd.stopServiceDiscovery(it) } }
        val res = mutableListOf<Svc>()
        val list = synchronized(seen) { seen.toList() }
        for (s in list) {   // une résolution à la fois (Android refuse les résolutions simultanées)
            val latch = CountDownLatch(1)
            var r: NsdServiceInfo? = null
            @Suppress("DEPRECATION")
            runCatching {
                nsd.resolveService(s, object : NsdManager.ResolveListener {
                    override fun onResolveFailed(s: NsdServiceInfo, e: Int) { latch.countDown() }
                    override fun onServiceResolved(s: NsdServiceInfo) { r = s; latch.countDown() }
                })
            }
            latch.await(3, TimeUnit.SECONDS)
            val x = r
            @Suppress("DEPRECATION")
            val host = x?.host?.hostAddress ?: ""
            val txt = x?.attributes?.entries?.filter { it.key in setOf("ty", "rs", "pdl", "is", "cs", "duplex", "usb_MDL", "product") }
                ?.joinToString("  ") { "${it.key}=${it.value?.let { v -> String(v) } ?: ""}" } ?: ""
            res += Svc(s.serviceType.trimEnd('.'), s.serviceName, host, x?.port ?: 0, txt)
        }
        return res
    }

    private fun wsDiscovery(): List<Triple<String, String, String>> {
        val probe = """<?xml version="1.0" encoding="utf-8"?><soap:Envelope xmlns:soap="http://www.w3.org/2003/05/soap-envelope" xmlns:wsa="http://schemas.xmlsoap.org/ws/2004/08/addressing" xmlns:wsd="http://schemas.xmlsoap.org/ws/2005/04/discovery"><soap:Header><wsa:To>urn:schemas-xmlsoap-org:ws:2005:04:discovery</wsa:To><wsa:Action>http://schemas.xmlsoap.org/ws/2005/04/discovery/Probe</wsa:Action><wsa:MessageID>urn:uuid:${UUID.randomUUID()}</wsa:MessageID></soap:Header><soap:Body><wsd:Probe/></soap:Body></soap:Envelope>""".toByteArray()
        val res = linkedMapOf<String, Triple<String, String, String>>()
        MulticastSocket().use { sock ->
            sock.soTimeout = 700
            val grp = InetAddress.getByName("239.255.255.250")
            repeat(2) { sock.send(DatagramPacket(probe, probe.size, grp, 3702)) }
            val end = System.currentTimeMillis() + 4000
            val buf = ByteArray(16384)
            while (System.currentTimeMillis() < end) {
                val p = DatagramPacket(buf, buf.size)
                try { sock.receive(p) } catch (e: Exception) { continue }
                val s = String(p.data, 0, p.length)
                if (!s.contains("ProbeMatch")) continue
                val ip = p.address.hostAddress ?: continue
                val types = Regex("<[^>]*Types>(.*?)</[^>]*Types>", RegexOption.DOT_MATCHES_ALL).find(s)?.groupValues?.get(1)?.trim() ?: ""
                val xa = Regex("<[^>]*XAddrs>(.*?)</[^>]*XAddrs>", RegexOption.DOT_MATCHES_ALL).find(s)?.groupValues?.get(1)?.trim() ?: ""
                res[ip + types] = Triple(ip, types, xa)
            }
        }
        return res.values.toList()
    }

    private fun port(ip: String, p: Int) = runCatching { Socket().use { it.connect(InetSocketAddress(ip, p), 800) }; true }.getOrDefault(false)

    private fun http(u: String): Pair<Int, String>? = runCatching {
        val c = URL(u).openConnection() as HttpURLConnection
        c.connectTimeout = 2500; c.readTimeout = 4000
        val code = c.responseCode
        val body = (if (code < 400) c.inputStream else c.errorStream)?.use { it.readBytes().toString(Charsets.UTF_8) } ?: ""
        c.disconnect(); code to body
    }.getOrNull()
}
