/// Build-time configuration, set with `--dart-define`.
///
/// Local development on a phone over USB: run `adb reverse tcp:3000
/// tcp:3000` once, and the default URL reaches the API on your computer.
/// Otherwise pass `--dart-define=API_BASE_URL=http://<host>:3000/api/v1`.
class AppConfig {
  const AppConfig({required this.apiBaseUrl});

  factory AppConfig.fromEnvironment() => AppConfig(
    apiBaseUrl: normalizeBaseUrl(
      const String.fromEnvironment(
        'API_BASE_URL',
        defaultValue: defaultApiBaseUrl,
      ),
    ),
  );

  /// The development URL from API spec §2.1.
  static const defaultApiBaseUrl = 'http://localhost:3000/api/v1';

  final String apiBaseUrl;

  /// Drops trailing slashes so paths like `/accounts` join cleanly.
  static String normalizeBaseUrl(String url) =>
      url.trim().replaceFirst(RegExp(r'/+$'), '');
}
