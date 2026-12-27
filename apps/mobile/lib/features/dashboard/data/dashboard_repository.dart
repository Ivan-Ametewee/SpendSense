import '../../../core/network/api_client.dart';
import '../../../shared/models/api_response.dart';
import '../domain/financial_overview.dart';

abstract interface class DashboardRepository {
  /// Task 12.1.8: GET /financial-overview.
  Future<FinancialOverview> overview();
}

class ApiDashboardRepository implements DashboardRepository {
  ApiDashboardRepository(this._api);

  final ApiClient _api;

  @override
  Future<FinancialOverview> overview() async => parseObject(
    await _api.get('/financial-overview'),
    FinancialOverview.fromJson,
  );
}
