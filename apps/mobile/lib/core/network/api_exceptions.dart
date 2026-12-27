import 'package:dio/dio.dart';

import '../errors/app_failure.dart';

/// Turns any Dio error into an [AppFailure] (spec §2.8 error envelope).
AppFailure failureFromDio(DioException e) {
  switch (e.type) {
    case DioExceptionType.connectionTimeout:
    case DioExceptionType.sendTimeout:
    case DioExceptionType.receiveTimeout:
    case DioExceptionType.transformTimeout:
      return const AppFailure(FailureKind.timeout);
    case DioExceptionType.connectionError:
      return const AppFailure(FailureKind.network);
    case DioExceptionType.unknown:
      if (e.error is AppFailure) return e.error! as AppFailure;
      return e.response == null
          ? const AppFailure(FailureKind.network)
          : _fromResponse(e.response!);
    case DioExceptionType.badCertificate:
    case DioExceptionType.cancel:
    case DioExceptionType.badResponse:
      return e.response == null
          ? const AppFailure(FailureKind.unknown)
          : _fromResponse(e.response!);
  }
}

AppFailure _fromResponse(Response<dynamic> r) {
  final body = r.data;
  final error = body is Map && body['error'] is Map
      ? body['error'] as Map
      : null;
  final details = error?['details'];
  return AppFailure.fromApi(
    statusCode: r.statusCode,
    code: error?['code'] as String?,
    message: error?['message'] as String?,
    requestId: error?['requestId'] as String?,
    details: details is List
        ? [
            for (final d in details)
              if (d is Map && d['field'] is String && d['message'] is String)
                FieldError(
                  field: d['field'] as String,
                  message: d['message'] as String,
                ),
          ]
        : const [],
  );
}
