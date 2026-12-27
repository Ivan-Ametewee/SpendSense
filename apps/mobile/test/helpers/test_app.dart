import 'package:drift/drift.dart' show DatabaseConnection;
import 'package:drift/native.dart';
import 'package:spendsense/core/database/app_database.dart';
import 'package:spendsense/core/database/database_providers.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_riverpod/misc.dart' show Override;
import 'package:spendsense/app/app.dart';
import 'package:spendsense/app/providers/app_providers.dart';
import 'package:spendsense/app/session/session_providers.dart';
import 'package:spendsense/core/network/network_providers.dart';
import 'package:spendsense/features/authentication/presentation/providers/auth_providers.dart';

import 'fake_api.dart';
import 'fake_auth_repository.dart';
import 'fake_onboarding_repository.dart';

/// The app with fake auth (signed out unless given) and onboarding
/// (already done unless given). Anything not overridden that reaches the
/// API gets a 503, so widget tests never touch the network.
Widget testApp({
  FakeAuthRepository? auth,
  FakeOnboardingRepository? onboarding,
  List<Override> overrides = const [],
  double textScale = 1,
}) => MediaQuery(
  data: MediaQueryData(textScaler: TextScaler.linear(textScale)),
  child: ProviderScope(
    retry: noAutomaticRetry,
    overrides: [
      authRepositoryProvider.overrideWithValue(auth ?? FakeAuthRepository()),
      onboardingRepositoryProvider.overrideWithValue(
        onboarding ?? FakeOnboardingRepository(),
      ),
      apiClientProvider.overrideWithValue(_offlineApi),
      appDatabaseProvider.overrideWith(memoryDatabase),
      ...overrides,
    ],
    child: const SpendSenseApp(),
  ),
);

final _offlineApi = fakeApi((_) => (503, null)).$1;

/// A fresh in-memory database per app, closed with it.
AppDatabase memoryDatabase(Ref ref) {
  // Synchronous stream closing: no timer left behind for widget tests.
  final db = AppDatabase(
    DatabaseConnection(
      NativeDatabase.memory(),
      closeStreamsSynchronously: true,
    ),
  );
  ref.onDispose(db.close);
  return db;
}
