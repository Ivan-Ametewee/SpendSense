import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../shared/widgets/state_views.dart';
import 'app_session.dart';
import 'session_providers.dart';

/// Shown while the session is checked, or with Retry if that failed.
class StartingPage extends ConsumerWidget {
  const StartingPage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final session = ref.watch(appSessionProvider);
    return Scaffold(
      body: SafeArea(
        child: ListenableBuilder(
          listenable: session,
          builder: (context, _) => session.stage == SessionStage.unavailable
              ? ErrorState(error: session.failure!, onRetry: session.check)
              : const Center(
                  child: CircularProgressIndicator(semanticsLabel: 'Loading'),
                ),
        ),
      ),
    );
  }
}
