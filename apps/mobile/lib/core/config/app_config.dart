/// Build-time configuration, set with `--dart-define`.
///
/// Local development on a phone over USB: run `adb reverse tcp:3000
/// tcp:3000` once, and the default URL reaches the API on your computer.
/// Otherwise pass `--dart-define=API_BASE_URL=http://<host>:3000/api/v1`.
///
/// Supabase: `--dart-define-from-file=config/dev.json` with SUPABASE_URL
/// and SUPABASE_ANON_KEY (the public anon key, never the service role).
class AppConfig {
  const AppConfig({
    required this.apiBaseUrl,
    this.supabaseUrl = '',
    this.supabaseAnonKey = '',
  });

  factory AppConfig.fromEnvironment() => AppConfig(
    apiBaseUrl: normalizeBaseUrl(
      const String.fromEnvironment(
        'API_BASE_URL',
        defaultValue: defaultApiBaseUrl,
      ),
    ),
    supabaseUrl: const String.fromEnvironment('SUPABASE_URL'),
    supabaseAnonKey: const String.fromEnvironment('SUPABASE_ANON_KEY'),
  );

  /// The development URL from API spec §2.1.
  static const defaultApiBaseUrl = 'http://localhost:3000/api/v1';

  final String apiBaseUrl;
  final String supabaseUrl;
  final String supabaseAnonKey;

  bool get hasSupabase => supabaseUrl.isNotEmpty && supabaseAnonKey.isNotEmpty;

  /// Drops trailing slashes so paths like `/accounts` join cleanly.
  static String normalizeBaseUrl(String url) =>
      url.trim().replaceFirst(RegExp(r'/+$'), '');
}
