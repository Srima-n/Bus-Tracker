import 'dart:convert';
import 'dart:io';
import 'package:flutter/material.dart';
import 'package:path_provider/path_provider.dart';
import 'package:share_plus/share_plus.dart';
import '../services/telemetry_collector.dart';

import 'passenger_live_screen.dart';

class FieldLoggerScreen extends StatefulWidget {
  const FieldLoggerScreen({super.key});

  @override
  State<FieldLoggerScreen> createState() => _FieldLoggerScreenState();
}

class _FieldLoggerScreenState extends State<FieldLoggerScreen> {
  final TelemetryCollector _collector = TelemetryCollector();
  final List<TelemetryPayload> _loggedData = [];
  TelemetryPayload? _latestPayload;
  String? _savedFilePath;
  String? _errorMessage;

  void _toggleLogging() async {
    if (_collector.isCollecting) {
      _collector.stopCollecting();
      await _saveDataToFile();
    } else {
      setState(() {
        _loggedData.clear();
        _latestPayload = null;
        _savedFilePath = null;
        _errorMessage = null;
      });
      await _collector.startCollecting(
        onPayload: (payload) {
          setState(() {
            _latestPayload = payload;
            _loggedData.add(payload);
            _errorMessage = null; // Clear any previous transient warning
          });
        },
        onError: (err) {
          setState(() {
            _errorMessage = err;
          });
        },
      );
    }
    setState(() {});
  }

  Future<void> _saveDataToFile() async {
    if (_loggedData.isEmpty) return;
    try {
      final dir = await getApplicationDocumentsDirectory();
      final file = File(
        '${dir.path}/bus_ride_${DateTime.now().millisecondsSinceEpoch}.json',
      );
      final jsonList = _loggedData.map((e) => e.toJson()).toList();
      await file.writeAsString(
        const JsonEncoder.withIndent('  ').convert(jsonList),
      );

      setState(() {
        _savedFilePath = file.path;
      });
    } catch (e) {
      print('Error saving log file: $e');
    }
  }

  Future<void> _shareLogFile() async {
    if (_savedFilePath == null) return;
    try {
      final xfile = XFile(_savedFilePath!);
      await Share.shareXFiles([xfile], text: 'Bus Ride Telemetry JSON Log');
    } catch (e) {
      print('Error sharing file: $e');
    }
  }

  @override
  void dispose() {
    _collector.stopCollecting();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final isRunning = _collector.isCollecting;

    return Scaffold(
      appBar: AppBar(
        title: const Text('Driver / Logger Mode'),
        backgroundColor: isRunning ? Colors.green[700] : Colors.blueGrey[800],
        foregroundColor: Colors.white,
        actions: [
          IconButton(
            tooltip: 'Passenger Live Arrival View',
            icon: const Icon(Icons.people_alt_outlined),
            onPressed: () {
              Navigator.push(
                context,
                MaterialPageRoute(
                  builder: (context) => const PassengerLiveScreen(),
                ),
              );
            },
          ),
        ],
      ),
      body: Padding(
        padding: const EdgeInsets.all(16.0),
        child: SingleChildScrollView(
          child: Column(
            children: [
              // Status Card
              Card(
                elevation: 3,
                child: Padding(
                  padding: const EdgeInsets.all(16.0),
                  child: Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            isRunning ? 'LOGGING ACTIVE' : 'LOGGER IDLE',
                            style: TextStyle(
                              fontWeight: FontWeight.bold,
                              color: isRunning ? Colors.green : Colors.grey,
                            ),
                          ),
                          Text('Recorded Pings: ${_loggedData.length}'),
                        ],
                      ),
                      ElevatedButton(
                        style: ElevatedButton.styleFrom(
                          backgroundColor: isRunning
                              ? Colors.red
                              : Colors.green,
                          foregroundColor: Colors.white,
                        ),
                        onPressed: _toggleLogging,
                        child: Text(isRunning ? 'Stop & Save' : 'Start Ride'),
                      ),
                    ],
                  ),
                ),
              ),
              const SizedBox(height: 12),

              // Diagnostics / Warning Banner
              if (_errorMessage != null) ...[
                Container(
                  width: double.infinity,
                  padding: const EdgeInsets.all(12),
                  decoration: BoxDecoration(
                    color: Colors.amber[50],
                    borderRadius: BorderRadius.circular(8),
                    border: Border.all(color: Colors.amber.shade300),
                  ),
                  child: Row(
                    children: [
                      const Icon(Icons.info_outline, color: Colors.amber),
                      const SizedBox(width: 8),
                      Expanded(
                        child: Text(
                          _errorMessage!,
                          style: TextStyle(
                            color: Colors.amber.shade900,
                            fontSize: 13,
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 12),
              ],

              // Live Telemetry Display
              if (_latestPayload != null) ...[
                Card(
                  elevation: 2,
                  child: Padding(
                    padding: const EdgeInsets.all(16.0),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: [
                            const Expanded(
                              child: Text(
                                'Live Vehicle Metrics (5s sync)',
                                style: TextStyle(fontWeight: FontWeight.bold),
                                overflow: TextOverflow.ellipsis,
                              ),
                            ),
                            const SizedBox(width: 8),
                            Container(
                              padding: const EdgeInsets.symmetric(
                                horizontal: 8,
                                vertical: 2,
                              ),
                              decoration: BoxDecoration(
                                color: Colors.green.shade100,
                                borderRadius: BorderRadius.circular(12),
                              ),
                              child: Text(
                                '±${_latestPayload!.accuracy.toStringAsFixed(1)}m GPS',
                                style: TextStyle(
                                  fontSize: 11,
                                  color: Colors.green.shade900,
                                  fontWeight: FontWeight.w600,
                                ),
                              ),
                            ),
                          ],
                        ),
                        const Divider(),
                        Text(
                          '📍 Coords: ${_latestPayload!.latitude.toStringAsFixed(6)}, ${_latestPayload!.longitude.toStringAsFixed(6)}',
                        ),
                        const SizedBox(height: 4),
                        Text(
                          '🚗 Speed: ${_latestPayload!.speedKmh.toStringAsFixed(1)} km/h',
                        ),
                        const SizedBox(height: 4),
                        Text(
                          '📳 Accel Variance: ${_latestPayload!.accelVariance.toStringAsFixed(4)}',
                        ),
                        const Divider(),
                        const Text(
                          '📡 Cell Tower Info:',
                          style: TextStyle(fontWeight: FontWeight.bold),
                        ),
                        const SizedBox(height: 4),
                        Text(
                          'Type: ${_latestPayload!.cellInfo?.type ?? "N/A"}',
                        ),
                        Text(
                          'CID: ${_latestPayload!.cellInfo?.cid ?? "N/A"} | LAC/TAC: ${_latestPayload!.cellInfo?.lac ?? "N/A"}',
                        ),
                        Text(
                          'ID: ${_latestPayload!.cellInfo?.identifier ?? "N/A"}',
                        ),
                        if (_latestPayload!.cellInfo?.dbm != null)
                          Text(
                            'Signal: ${_latestPayload!.cellInfo!.dbm} dBm',
                          ),
                      ],
                    ),
                  ),
                ),
              ],

              if (_savedFilePath != null) ...[
                const SizedBox(height: 16),
                Container(
                  padding: const EdgeInsets.all(14),
                  decoration: BoxDecoration(
                    color: Colors.blue[50],
                    borderRadius: BorderRadius.circular(10),
                    border: Border.all(color: Colors.blue.shade200),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      const Row(
                        children: [
                          Icon(Icons.check_circle, color: Colors.green, size: 20),
                          SizedBox(width: 6),
                          Text(
                            'Log Saved Successfully',
                            style: TextStyle(
                              fontWeight: FontWeight.bold,
                              color: Colors.blueGrey,
                              fontSize: 14,
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 8),
                      SelectableText(
                        _savedFilePath!,
                        style: TextStyle(
                          fontSize: 11,
                          color: Colors.blueGrey.shade800,
                          fontFamily: 'monospace',
                        ),
                      ),
                      const SizedBox(height: 12),
                      ElevatedButton.icon(
                        style: ElevatedButton.styleFrom(
                          backgroundColor: Colors.blue[700],
                          foregroundColor: Colors.white,
                          padding: const EdgeInsets.symmetric(
                            horizontal: 16,
                            vertical: 10,
                          ),
                          shape: RoundedRectangleBorder(
                            borderRadius: BorderRadius.circular(8),
                          ),
                        ),
                        icon: const Icon(Icons.share, size: 18),
                        label: const Text('Export / Share Log File'),
                        onPressed: _shareLogFile,
                      ),
                    ],
                  ),
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }
}
