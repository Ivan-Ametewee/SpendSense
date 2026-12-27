import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../app/theme/app_spacing.dart';
import '../../core/errors/app_failure.dart';

/// A grey placeholder shaped like the content that is loading.
class SkeletonBox extends StatelessWidget {
  const SkeletonBox({super.key, this.width, this.height = 16, this.radius});

  final double? width;
  final double height;
  final BorderRadius? radius;

  @override
  Widget build(BuildContext context) {
    return Container(
      width: width,
      height: height,
      decoration: BoxDecoration(
        color: Theme.of(context).colorScheme.surfaceContainerHighest,
        borderRadius: radius ?? AppRadius.smAll,
      ),
    );
  }
}

/// A few skeleton list rows; the default loading look for lists.
class SkeletonList extends StatelessWidget {
  const SkeletonList({super.key, this.rows = 4});

  final int rows;

  @override
  Widget build(BuildContext context) {
    return Semantics(
      label: 'Loading',
      child: ExcludeSemantics(
        child: Padding(
          padding: AppSpacing.screen,
          child: Column(
            children: [
              for (var i = 0; i < rows; i++)
                const Padding(
                  padding: EdgeInsets.symmetric(vertical: AppSpacing.md),
                  child: Row(
                    children: [
                      SkeletonBox(width: 40, height: 40),
                      SizedBox(width: AppSpacing.md),
                      Expanded(child: SkeletonBox()),
                      SizedBox(width: AppSpacing.xl),
                      SkeletonBox(width: 72),
                    ],
                  ),
                ),
            ],
          ),
        ),
      ),
    );
  }
}

/// Icon, one sentence and an optional primary action.
class EmptyState extends StatelessWidget {
  const EmptyState({
    super.key,
    required this.icon,
    required this.message,
    this.actionLabel,
    this.onAction,
  });

  final IconData icon;
  final String message;
  final String? actionLabel;
  final VoidCallback? onAction;

  @override
  Widget build(BuildContext context) {
    return _Centered(
      icon: icon,
      message: message,
      action: actionLabel == null
          ? null
          : FilledButton(onPressed: onAction, child: Text(actionLabel!)),
    );
  }
}

/// A plain-language error with Retry. Never shows raw errors.
class ErrorState extends StatelessWidget {
  const ErrorState({super.key, required this.error, this.onRetry});

  final Object error;
  final VoidCallback? onRetry;

  /// Safe text for any error: AppFailure copy, or a generic message.
  static String messageFor(Object error) => error is AppFailure
      ? error.message
      : AppFailure.defaultMessage(FailureKind.unknown);

  @override
  Widget build(BuildContext context) {
    final offline =
        error is AppFailure &&
        (error as AppFailure).kind == FailureKind.network;
    return _Centered(
      icon: offline ? Icons.cloud_off_outlined : Icons.error_outline,
      message: messageFor(error),
      action: onRetry == null
          ? null
          : OutlinedButton(onPressed: onRetry, child: const Text('Try again')),
    );
  }
}

class _Centered extends StatelessWidget {
  const _Centered({required this.icon, required this.message, this.action});

  final IconData icon;
  final String message;
  final Widget? action;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Center(
      child: SingleChildScrollView(
        padding: const EdgeInsets.all(AppSpacing.xl),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(icon, size: 48, color: theme.colorScheme.onSurfaceVariant),
            const SizedBox(height: AppSpacing.lg),
            Text(
              message,
              textAlign: TextAlign.center,
              style: theme.textTheme.bodyLarge,
            ),
            if (action != null) ...[
              const SizedBox(height: AppSpacing.xl),
              action!,
            ],
          ],
        ),
      ),
    );
  }
}

/// Renders the four states of async data (UI skill §6): loading, error,
/// empty and data.
class AsyncStateView<T> extends StatelessWidget {
  const AsyncStateView({
    super.key,
    required this.value,
    required this.data,
    this.loading,
    this.isEmpty,
    this.empty,
    this.onRetry,
  });

  final AsyncValue<T> value;
  final Widget Function(T data) data;
  final Widget? loading;
  final bool Function(T data)? isEmpty;
  final Widget? empty;
  final VoidCallback? onRetry;

  @override
  Widget build(BuildContext context) {
    return value.when(
      skipLoadingOnRefresh: true,
      loading: () => loading ?? const SkeletonList(),
      error: (e, _) => ErrorState(error: e, onRetry: onRetry),
      data: (d) =>
          (empty != null && (isEmpty?.call(d) ?? false)) ? empty! : data(d),
    );
  }
}
