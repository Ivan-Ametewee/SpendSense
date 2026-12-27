import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../../app/router/route_names.dart';
import '../../../../app/theme/app_spacing.dart';
import '../../../authentication/presentation/providers/auth_providers.dart';

/// Everything that isn't a main tab: records to manage, and sign-out.
class MorePage extends ConsumerWidget {
  const MorePage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    return Scaffold(
      appBar: AppBar(title: const Text('More')),
      body: ListView(
        padding: const EdgeInsets.symmetric(vertical: AppSpacing.sm),
        children: [
          ListTile(
            leading: const Icon(Icons.account_balance_wallet_outlined),
            title: const Text('Accounts'),
            subtitle: const Text('Cash, bank and Mobile Money'),
            trailing: const Icon(Icons.chevron_right),
            onTap: () => context.go(RoutePaths.accounts),
          ),
          ListTile(
            leading: const Icon(Icons.event_available_outlined),
            title: const Text('Expected income'),
            subtitle: const Text('Pay and other money on its way'),
            trailing: const Icon(Icons.chevron_right),
            onTap: () => context.go(RoutePaths.expectedIncome),
          ),
          ListTile(
            leading: const Icon(Icons.event_note_outlined),
            title: const Text('Bills'),
            subtitle: const Text('Rent, fees and regular payments'),
            trailing: const Icon(Icons.chevron_right),
            onTap: () => context.go(RoutePaths.bills),
          ),
          ListTile(
            leading: const Icon(Icons.savings_outlined),
            title: const Text('Savings goals'),
            subtitle: const Text('What you are saving towards'),
            trailing: const Icon(Icons.chevron_right),
            onTap: () => context.go(RoutePaths.savingsGoals),
          ),
          ListTile(
            leading: const Icon(Icons.handshake_outlined),
            title: const Text('Debts'),
            subtitle: const Text('Loans and money owed to you'),
            trailing: const Icon(Icons.chevron_right),
            onTap: () => context.go(RoutePaths.debts),
          ),
          const Divider(),
          ListTile(
            leading: const Icon(Icons.logout),
            title: const Text('Sign out'),
            onTap: () => ref.read(authRepositoryProvider).signOut(),
          ),
        ],
      ),
    );
  }
}
