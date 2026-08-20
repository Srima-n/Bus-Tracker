package com.bustracker.app.bus_tracker_app

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import android.telephony.*
import androidx.annotation.NonNull
import androidx.core.content.ContextCompat
import io.flutter.embedding.android.FlutterActivity
import io.flutter.embedding.engine.FlutterEngine
import io.flutter.plugin.common.MethodChannel

class MainActivity: FlutterActivity() {
    private val CHANNEL = "com.bustracker.app/telephony"

    override fun configureFlutterEngine(@NonNull flutterEngine: FlutterEngine) {
        super.configureFlutterEngine(flutterEngine)

        MethodChannel(flutterEngine.dartExecutor.binaryMessenger, CHANNEL).setMethodCallHandler { call, result ->
            if (call.method == "getCellInfo") {
                fetchCellTowerInfo(result)
            } else {
                result.notImplemented()
            }
        }
    }

    private fun fetchCellTowerInfo(result: MethodChannel.Result) {
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_FINE_LOCATION) != PackageManager.PERMISSION_GRANTED) {
            result.error("PERMISSION_DENIED", "ACCESS_FINE_LOCATION permission required.", null)
            return
        }

        val telephonyManager = getSystemService(Context.TELEPHONY_SERVICE) as? TelephonyManager
        if (telephonyManager == null) {
            result.error("UNAVAILABLE", "TelephonyManager not found.", null)
            return
        }

        try {
            val cellInfoList: List<CellInfo>? = telephonyManager.allCellInfo
            if (cellInfoList.isNullOrEmpty()) {
                result.success(null)
                return
            }

            val registeredCell = cellInfoList.firstOrNull { it.isRegistered } ?: cellInfoList.first()
            result.success(parseCellInfo(registeredCell))
        } catch (e: Exception) {
            result.error("ERROR", e.localizedMessage, null)
        }
    }

    private fun parseCellInfo(cellInfo: CellInfo): Map<String, Any?> {
        val data = mutableMapOf<String, Any?>()

        when (cellInfo) {
            is CellInfoLte -> {
                val id = cellInfo.cellIdentity
                data["type"] = "LTE"
                data["mcc"] = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) id.mccString?.toIntOrNull() else id.mcc
                data["mnc"] = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) id.mncString?.toIntOrNull() else id.mnc
                data["lac"] = sanitizeValue(id.tac)
                data["cid"] = sanitizeValue(id.ci)
                data["dbm"] = cellInfo.cellSignalStrength.dbm
            }
            is CellInfoWcdma -> {
                val id = cellInfo.cellIdentity
                data["type"] = "WCDMA"
                data["mcc"] = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) id.mccString?.toIntOrNull() else id.mcc
                data["mnc"] = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) id.mncString?.toIntOrNull() else id.mnc
                data["lac"] = sanitizeValue(id.lac)
                data["cid"] = sanitizeValue(id.cid)
                data["dbm"] = cellInfo.cellSignalStrength.dbm
            }
            is CellInfoGsm -> {
                val id = cellInfo.cellIdentity
                data["type"] = "GSM"
                data["mcc"] = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) id.mccString?.toIntOrNull() else sanitizeValue(id.mcc)
                data["mnc"] = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) id.mncString?.toIntOrNull() else sanitizeValue(id.mnc)
                data["lac"] = sanitizeValue(id.lac)
                data["cid"] = sanitizeValue(id.cid)
                data["dbm"] = cellInfo.cellSignalStrength.dbm
            }
            else -> {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q && cellInfo is CellInfoNr) {
                    val id = cellInfo.cellIdentity as? CellIdentityNr
                    data["type"] = "NR"
                    data["mcc"] = id?.mccString?.toIntOrNull()
                    data["mnc"] = id?.mncString?.toIntOrNull()
                    data["lac"] = id?.tac?.let { sanitizeValue(it) }
                    data["cid"] = id?.nci?.let { if (it == Long.MAX_VALUE || it == -1L) null else it }
                    data["dbm"] = cellInfo.cellSignalStrength.dbm
                } else {
                    data["type"] = "UNKNOWN"
                }
            }
        }
        return data
    }

    private fun sanitizeValue(v: Int): Int? = if (v == Int.MAX_VALUE || v == -1) null else v
}