import 'package:flutter/services.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

/// Minimal key-value secrets store (Keystore / Keychain on devices).
abstract interface class SecretStore {
  Future<String?> read(String key);
  Future<void> write(String key, String value);
  Future<void> delete(String key);
}

class FlutterSecretStore implements SecretStore {
  const FlutterSecretStore([this._storage = const FlutterSecureStorage()]);

  final FlutterSecureStorage _storage;

  @override
  Future<String?> read(String key) => _storage.read(key: key);

  @override
  Future<void> write(String key, String value) =>
      _storage.write(key: key, value: value);

  @override
  Future<void> delete(String key) => _storage.delete(key: key);
}

/// Task 10.2.7: keeps the Supabase session (including its refresh token)
/// in secure storage instead of plain shared preferences, so the user
/// stays signed in across restarts.
class SecureSessionStorage extends LocalStorage {
  SecureSessionStorage(this._store);

  static const key = 'spendsense.auth.session';

  final SecretStore _store;

  @override
  Future<void> initialize() async {}

  @override
  Future<bool> hasAccessToken() async => (await accessToken()) != null;

  /// The persisted session JSON. An unreadable entry (e.g. the device key
  /// was reset) is cleared and treated as signed out.
  @override
  Future<String?> accessToken() async {
    try {
      return await _store.read(key);
    } on PlatformException {
      await removePersistedSession();
      return null;
    }
  }

  @override
  Future<void> removePersistedSession() async {
    try {
      await _store.delete(key);
    } on PlatformException {
      // Nothing readable is left to remove.
    }
  }

  @override
  Future<void> persistSession(String persistSessionString) =>
      _store.write(key, persistSessionString);
}
