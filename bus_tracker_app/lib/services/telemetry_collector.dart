import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'dart:math';
import 'package:geolocator/geolocator.dart';
import 'package:sensors_plus/sensors_plus.dart';
import 'package:permission_handler/permission_handler.dart';
import 'telephony_service.dart';

// Backend server URL pointing to your PC on the local Wi-Fi network
const String backendServerUrl = "http://10.25.189.160:3000/api/telemetry";

class TelemetryPayload {
  final DateTime timestamp;
  final double latitude;
  final double longitude;
  final double speedKmh;
  final double altitude;
  final double accuracy;
  final double accelVariance;
  final CellTowerInfo? cellInfo;

  TelemetryPayload({
    required this.timestamp,
    required this.latitude,
    required this.longitude,
    required this.speedKmh,
    required this.altitude,
    required this.accuracy,
    required this.accelVariance,
    this.cellInfo,
  });

  Map<String, dynamic> toJson() => {
    'timestamp': timestamp.toIso8601String(),
    'latitude': latitude,
    'longitude': longitude,
    'speed_kmh': double.parse(speedKmh.toStringAsFixed(2)),
    'altitude': double.parse(altitude.toStringAsFixed(1)),
    'accuracy': double.parse(accuracy.toStringAsFixed(1)),
    'accel_variance': double.parse(accelVariance.toStringAsFixed(4)),
    'cell': cellInfo?.toJson(),
  };
}

class TelemetryCollector {
  Timer? _timer;
  StreamSubscription<UserAccelerometerEvent>? _accelSub;

  final List<double> _accelMagnitudes = [];
  bool _isCollecting = false;
  bool get isCollecting => _isCollecting;

  /// Starts periodic 5-second sampling with immediate first ping
  Future<void> startCollecting({
    required Function(TelemetryPayload) onPayload,
    Function(String error)? onError,
  }) async {
    if (_isCollecting) return;
    _isCollecting = true;
    _accelMagnitudes.clear();

    // 1. Ensure Location Permissions & Services are enabled
    bool serviceEnabled = await Geolocator.isLocationServiceEnabled();
    if (!serviceEnabled) {
      onError?.call("Device Location (GPS) is disabled. Please turn on GPS.");
      _isCollecting = false;
      return;
    }

    LocationPermission permission = await Geolocator.checkPermission();
    if (permission == LocationPermission.denied) {
      permission = await Geolocator.requestPermission();
      if (permission == LocationPermission.denied) {
        onError?.call("Location permission was denied.");
        _isCollecting = false;
        return;
      }
    }

    if (permission == LocationPermission.deniedForever) {
      onError?.call(
        "Location permission is permanently denied. Enable in App Settings.",
      );
      _isCollecting = false;
      return;
    }

    // 2. Also request phone permission for TelephonyManager
    final phoneStatus = await Permission.phone.request();
    if (!phoneStatus.isGranted) {
      print("Warning: Phone state permission not granted.");
    }

    // 3. Listen to user acceleration (excluding gravity)
    try {
      _accelSub = userAccelerometerEventStream().listen((
        UserAccelerometerEvent event,
      ) {
        final magnitude = sqrt(
          event.x * event.x + event.y * event.y + event.z * event.z,
        );
        _accelMagnitudes.add(magnitude);

        if (_accelMagnitudes.length > 100) {
          _accelMagnitudes.removeAt(0);
        }
      });
    } catch (e) {
      print("Accelerometer stream warning: $e");
    }

    // 4. Sample immediately on start so UI gets immediate feedback
    _sampleAndEmit(onPayload, onError);

    // 5. Sample consolidated payload every 5 seconds
    _timer = Timer.periodic(const Duration(seconds: 5), (_) {
      _sampleAndEmit(onPayload, onError);
    });
  }

  Future<void> _sampleAndEmit(
    Function(TelemetryPayload) onPayload,
    Function(String)? onError,
  ) async {
    final payload = await _sampleTelemetry(onError);
    if (payload != null && _isCollecting) {
      onPayload(payload);
      _streamToBackend(payload);
    }
  }

  void _streamToBackend(TelemetryPayload payload) async {
    try {
      final client = HttpClient();
      client.connectionTimeout = const Duration(seconds: 3);
      final request = await client.postUrl(Uri.parse(backendServerUrl));
      request.headers.set('content-type', 'application/json');
      request.add(utf8.encode(jsonEncode(payload.toJson())));
      final response = await request.close();
      if (response.statusCode == 200) {
        // Successfully delivered to live backend
      }
    } catch (e) {
      // Backend may be offline or unreachable on Wi-Fi - non-blocking
      print('Backend stream info: $e');
    }
  }

  /// Stop sampling
  void stopCollecting() {
    _timer?.cancel();
    _accelSub?.cancel();
    _isCollecting = false;
    _accelMagnitudes.clear();
  }

  Future<TelemetryPayload?> _sampleTelemetry(Function(String)? onError) async {
    try {
      // Fetch latest GPS position (with fallback to lastKnownPosition if timeout occurs)
      Position? position;
      try {
        position = await Geolocator.getCurrentPosition(
          desiredAccuracy: LocationAccuracy.high,
          timeLimit: const Duration(seconds: 4),
        );
      } catch (gpsError) {
        // Fallback to last known position if current fix is slow/indoor
        position = await Geolocator.getLastKnownPosition();
        if (position == null) {
          onError?.call("Acquiring GPS fix... (${gpsError.toString()})");
          return null;
        }
      }

      // Fetch latest Cell Tower info from Kotlin MethodChannel
      CellTowerInfo? cell;
      try {
        cell = await TelephonyService.getCurrentCellInfo();
      } catch (cellError) {
        print('Cell Tower info error: $cellError');
      }

      // Compute variance of acceleration
      final variance = _computeVariance(_accelMagnitudes);

      return TelemetryPayload(
        timestamp: DateTime.now(),
        latitude: position.latitude,
        longitude: position.longitude,
        speedKmh: position.speed * 3.6, // m/s to km/h
        altitude: position.altitude,
        accuracy: position.accuracy,
        accelVariance: variance,
        cellInfo: cell,
      );
    } catch (e) {
      print('Error sampling telemetry: $e');
      onError?.call("Telemetry error: $e");
      return null;
    }
  }

  double _computeVariance(List<double> values) {
    if (values.isEmpty) return 0.0;
    final mean = values.reduce((a, b) => a + b) / values.length;
    final sumSquaredDiff = values.fold(
      0.0,
      (sum, val) => sum + pow(val - mean, 2),
    );
    return sumSquaredDiff / values.length;
  }
}
