import 'package:flutter_riverpod/flutter_riverpod.dart';

/// Sample application-level provider: the display name of the app.
final appNameProvider = Provider<String>((ref) => 'SpendSense');

/// No automatic provider retries: errors show a plain message with
/// "Try again", and retrying a rejected request wouldn't help.
Duration? noAutomaticRetry(int retryCount, Object error) => null;
