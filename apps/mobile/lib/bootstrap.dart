import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import 'app/app.dart';
import 'app/providers/app_providers.dart';
import 'core/config/app_config.dart';
import 'core/network/network_providers.dart';
import 'core/security/secure_storage.dart';
import 'features/authentication/data/supabase_auth_repository.dart';
import 'features/authentication/presentation/providers/auth_providers.dart';

/// Initialises services, then runs the app with real implementations.
Future<void> bootstrap() async {
  WidgetsFlutterBinding.ensureInitialized();
  final config = AppConfig.fromEnvironment();
  if (!config.hasSupabase) {
    throw StateError(
      'Supabase is not configured. Run with '
      '--dart-define-from-file=config/dev.json (see config/dev.example.json).',
    );
  }
  await Supabase.initialize(
    url: config.supabaseUrl,
    publishableKey: config.supabaseAnonKey,
    authOptions: FlutterAuthClientOptions(
      localStorage: SecureSessionStorage(const FlutterSecretStore()),
    ),
  );
  final auth = Supabase.instance.client.auth;
  runApp(
    ProviderScope(
      retry: noAutomaticRetry,
      overrides: [
        appConfigProvider.overrideWithValue(config),
        authRepositoryProvider.overrideWithValue(SupabaseAuthRepository(auth)),
        accessTokenSourceProvider.overrideWithValue(SupabaseTokenSource(auth)),
      ],
      child: const SpendSenseApp(),
    ),
  );
}
