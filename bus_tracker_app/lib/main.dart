import 'package:flutter/material.dart';
import 'screens/field_logger_screen.dart';

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  runApp(const BusTrackerApp());
}

class BusTrackerApp extends StatelessWidget {
  const BusTrackerApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'Bus Tracker Field Logger',
      debugShowCheckedModeBanner: false,
      theme: ThemeData(primarySwatch: Colors.blue, useMaterial3: true),
      home: const FieldLoggerScreen(),
    );
  }
}
