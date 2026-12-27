import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:spendsense/core/security/secure_storage.dart';

class _MemoryStore implements SecretStore {
  final values = <String, String>{};
  bool broken = false;

  @override
  Future<String?> read(String key) async {
    if (broken) throw PlatformException(code: 'BadPaddingException');
    return values[key];
  }

  @override
  Future<void> write(String key, String value) async => values[key] = value;

  @override
  Future<void> delete(String key) async => values.remove(key);
}

void main() {
  test('persists, restores and removes the session', () async {
    final store = _MemoryStore();
    final storage = SecureSessionStorage(store);
    await storage.initialize();
    expect(await storage.hasAccessToken(), isFalse);

    await storage.persistSession('{"access_token":"t"}');
    expect(store.values[SecureSessionStorage.key], '{"access_token":"t"}');

    final afterRestart = SecureSessionStorage(store);
    expect(await afterRestart.hasAccessToken(), isTrue);
    expect(await afterRestart.accessToken(), '{"access_token":"t"}');

    await afterRestart.removePersistedSession();
    expect(await afterRestart.hasAccessToken(), isFalse);
  });

  test('an unreadable entry is cleared and treated as signed out', () async {
    final store = _MemoryStore()..values[SecureSessionStorage.key] = 'x';
    store.broken = true;
    final storage = SecureSessionStorage(store);
    expect(await storage.accessToken(), isNull);
    store.broken = false;
    expect(store.values, isEmpty);
  });
}
