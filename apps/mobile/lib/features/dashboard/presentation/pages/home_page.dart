import 'package:flutter/material.dart';

import '../../../../app/theme/app_spacing.dart';

/// Placeholder main application screen (real dashboard: Phase 12).
class HomePage extends StatelessWidget {
  const HomePage({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Home')),
      body: Padding(
        padding: AppSpacing.screen.copyWith(top: AppSpacing.lg),
        child: Text(
          'Your dashboard will appear here.',
          style: Theme.of(context).textTheme.bodyLarge,
        ),
      ),
    );
  }
}
