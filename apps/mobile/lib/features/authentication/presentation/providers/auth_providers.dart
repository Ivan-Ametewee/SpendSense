import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../domain/auth_repository.dart';

/// Overridden at startup with the Supabase implementation (Task 10.2.5).
final authRepositoryProvider = Provider<AuthRepository>(
  (ref) => throw UnimplementedError('AuthRepository is not configured.'),
);
