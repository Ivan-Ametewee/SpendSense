import 'package:flutter/widgets.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_riverpod/misc.dart' show Override;
import 'package:spendsense/app/app.dart';
import 'package:spendsense/features/authentication/presentation/providers/auth_providers.dart';

import 'fake_auth_repository.dart';

/// The app with a fake auth repository (signed out unless given one).
Widget testApp({
  FakeAuthRepository? auth,
  List<Override> overrides = const [],
  double textScale = 1,
}) => MediaQuery(
  data: MediaQueryData(textScaler: TextScaler.linear(textScale)),
  child: ProviderScope(
    overrides: [
      authRepositoryProvider.overrideWithValue(auth ?? FakeAuthRepository()),
      ...overrides,
    ],
    child: const SpendSenseApp(),
  ),
);
