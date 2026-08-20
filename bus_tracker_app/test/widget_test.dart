import 'package:flutter_test/flutter_test.dart';
import 'package:bus_tracker_app/main.dart';

void main() {
  testWidgets('App smoke test builds successfully', (
    WidgetTester tester,
  ) async {
    // Build our app and trigger a frame.
    await tester.pumpWidget(const BusTrackerApp());

    // Verify that the title appears
    expect(find.text('Field Ride Logger (Track A)'), findsOneWidget);
  });
}
