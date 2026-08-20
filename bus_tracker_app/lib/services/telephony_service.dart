import 'package:flutter/services.dart';
import 'package:permission_handler/permission_handler.dart';

class CellTowerInfo {
  final String type;
  final int? mcc;
  final int? mnc;
  final int? lac; // Location Area Code / TAC for LTE
  final int? cid; // Cell Tower ID / NCI for 5G
  final int? dbm; // Signal Strength

  CellTowerInfo({
    required this.type,
    this.mcc,
    this.mnc,
    this.lac,
    this.cid,
    this.dbm,
  });

  factory CellTowerInfo.fromMap(Map<dynamic, dynamic> map) {
    return CellTowerInfo(
      type: map['type'] as String? ?? 'UNKNOWN',
      mcc: map['mcc'] as int?,
      mnc: map['mnc'] as int?,
      lac: map['lac'] as int?,
      cid: map['cid'] is int
          ? map['cid'] as int
          : (map['cid'] as num?)?.toInt(),
      dbm: map['dbm'] as int?,
    );
  }

  /// Formatted identifier string (e.g., "404-45-1204-58291")
  String get identifier => '${mcc ?? 0}-${mnc ?? 0}-${lac ?? 0}-${cid ?? 0}';

  Map<String, dynamic> toJson() => {
    'type': type,
    'mcc': mcc,
    'mnc': mnc,
    'lac': lac,
    'cid': cid,
    'dbm': dbm,
    'identifier': identifier,
  };

  @override
  String toString() =>
      'CellTowerInfo(Type: $type, MCC: $mcc, MNC: $mnc, LAC/TAC: $lac, CID: $cid, Signal: $dbm dBm)';
}

class TelephonyService {
  static const MethodChannel _channel = MethodChannel(
    'com.bustracker.app/telephony',
  );

  /// Requests permissions and extracts the current active Cell Tower ID
  static Future<CellTowerInfo?> getCurrentCellInfo() async {
    // Location permission is strictly required by Android's TelephonyManager
    final status = await Permission.location.request();
    if (!status.isGranted) {
      throw Exception(
        'Location permission is required to read Cell Tower IDs.',
      );
    }

    try {
      final Map<dynamic, dynamic>? result = await _channel.invokeMethod(
        'getCellInfo',
      );
      if (result == null) return null;
      return CellTowerInfo.fromMap(result);
    } on PlatformException catch (e) {
      print('Failed to read Cell Tower Info: ${e.message}');
      return null;
    }
  }
}
