import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../../core/network/network_providers.dart';
import '../../../authentication/presentation/providers/auth_providers.dart';
import '../../data/dashboard_repository.dart';
import '../../domain/financial_overview.dart';

final dashboardRepositoryProvider = Provider<DashboardRepository>(
  (ref) => ApiDashboardRepository(ref.watch(apiClientProvider)),
);

/// The overview. Every action that moves money or adds a bill
/// invalidates it.
final overviewProvider = FutureProvider.autoDispose<FinancialOverview>((ref) {
  ref.watch(currentUserIdProvider);
  return ref.watch(dashboardRepositoryProvider).overview();
});
