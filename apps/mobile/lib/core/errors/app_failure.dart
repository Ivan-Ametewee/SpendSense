/// What went wrong, in terms the UI can act on.
enum FailureKind {
  /// No connection to the server.
  network,
  timeout,

  /// Signed out or the session expired: sign in again.
  unauthorized,
  forbidden,
  notFound,

  /// The input was wrong; see [AppFailure.details].
  validation,

  /// A duplicate or conflicting change.
  conflict,

  /// Valid input that breaks a financial rule (HTTP 422).
  business,
  rateLimited,

  /// A dependency (e.g. the AI coach) is temporarily unavailable.
  unavailable,
  server,
  unknown,
}

/// A problem with one input field.
class FieldError {
  const FieldError({required this.field, required this.message});

  final String field;
  final String message;

  @override
  bool operator ==(Object other) =>
      other is FieldError && other.field == field && other.message == message;

  @override
  int get hashCode => Object.hash(field, message);
}

/// The one error type features see. [message] is always safe to show.
class AppFailure implements Exception {
  const AppFailure(
    this.kind, {
    String? message,
    this.code,
    this.details = const [],
    this.requestId,
  }) : _message = message;

  /// From the API error envelope (spec §2.8). Server messages are shown
  /// only where the backend writes them for users: validation and
  /// financial-rule errors.
  factory AppFailure.fromApi({
    required int? statusCode,
    String? code,
    String? message,
    List<FieldError> details = const [],
    String? requestId,
  }) {
    final kind = _kindFor(statusCode, code);
    final userFacing =
        kind == FailureKind.validation ||
        kind == FailureKind.business ||
        kind == FailureKind.conflict;
    return AppFailure(
      kind,
      message: userFacing ? message : null,
      code: code,
      details: details,
      requestId: requestId,
    );
  }

  final FailureKind kind;
  final String? _message;

  /// The backend error code, e.g. `INSUFFICIENT_FINANCIAL_DATA`.
  final String? code;
  final List<FieldError> details;
  final String? requestId;

  String get message =>
      (_message == null || _message.isEmpty) ? defaultMessage(kind) : _message;

  /// The message for [field], if the server rejected it.
  String? fieldMessage(String field) {
    for (final d in details) {
      if (d.field == field) return d.message;
    }
    return null;
  }

  /// Plain-language copy for each kind (UI skill §6: never raw errors).
  static String defaultMessage(FailureKind kind) => switch (kind) {
    FailureKind.network =>
      "You're offline. Check your connection and try again.",
    FailureKind.timeout => 'This is taking too long. Please try again.',
    FailureKind.unauthorized => 'Your session has ended. Please sign in again.',
    FailureKind.forbidden => "You don't have access to this.",
    FailureKind.notFound => "We couldn't find that. It may have been removed.",
    FailureKind.validation => 'Some details need fixing.',
    FailureKind.conflict =>
      'This was changed somewhere else. Refresh and try again.',
    FailureKind.business => "That can't be done right now.",
    FailureKind.rateLimited =>
      "You're going a bit fast. Wait a moment and try again.",
    FailureKind.unavailable =>
      'This is temporarily unavailable. Please try again soon.',
    FailureKind.server || FailureKind.unknown =>
      'Something went wrong on our side. Please try again.',
  };

  static FailureKind _kindFor(int? status, String? code) {
    switch (code) {
      case 'VALIDATION_ERROR':
        return FailureKind.validation;
      case 'UNAUTHORIZED':
        return FailureKind.unauthorized;
      case 'FORBIDDEN':
        return FailureKind.forbidden;
      case 'RESOURCE_NOT_FOUND':
        return FailureKind.notFound;
      case 'DUPLICATE_OPERATION' || 'IDEMPOTENCY_KEY_REUSED' || 'SYNC_CONFLICT':
        return FailureKind.conflict;
      case 'RATE_LIMIT_EXCEEDED':
        return FailureKind.rateLimited;
      case 'AI_PROVIDER_UNAVAILABLE' || 'AI_RESPONSE_INVALID':
        return FailureKind.unavailable;
    }
    return switch (status) {
      400 => FailureKind.validation,
      401 => FailureKind.unauthorized,
      403 => FailureKind.forbidden,
      404 => FailureKind.notFound,
      409 || 412 => FailureKind.conflict,
      422 => FailureKind.business,
      429 => FailureKind.rateLimited,
      502 || 503 || 504 => FailureKind.unavailable,
      final s? when s >= 500 => FailureKind.server,
      _ => FailureKind.unknown,
    };
  }

  @override
  String toString() =>
      'AppFailure($kind${code == null ? '' : ', $code'}'
      '${requestId == null ? '' : ', request $requestId'})';
}
