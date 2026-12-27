import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../../app/router/route_names.dart';
import '../../../../app/theme/app_spacing.dart';
import '../../../../core/errors/app_failure.dart';
import '../../../../core/formatting/date_formatter.dart';
import '../../../../shared/widgets/state_views.dart';
import '../../domain/coach.dart';
import '../providers/coach_providers.dart';

/// Task 13.1.5: the Coach tab. Earlier conversations, newest first.
class ConversationsPage extends ConsumerWidget {
  const ConversationsPage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final list = ref.watch(conversationsProvider);
    void ask() => context.push(RoutePaths.newChat);
    return Scaffold(
      appBar: AppBar(title: const Text('Coach')),
      floatingActionButton: FloatingActionButton.extended(
        onPressed: ask,
        icon: const Icon(Icons.chat_outlined),
        label: const Text('Ask'),
      ),
      body: AsyncStateView<List<Conversation>>(
        value: list,
        onRetry: () => ref.invalidate(conversationsProvider),
        data: (items) => items.isEmpty
            ? const EmptyState(
                icon: Icons.forum_outlined,
                message:
                    'Ask about your spending, upcoming bills or whether you '
                    'can afford something. Answers use your own records.',
              )
            : RefreshIndicator(
                onRefresh: () => ref.refresh(conversationsProvider.future),
                child: ListView(
                  physics: const AlwaysScrollableScrollPhysics(),
                  padding: const EdgeInsets.only(bottom: AppSpacing.xxxl * 2),
                  children: [
                    for (final c in items) _ConversationTile(conversation: c),
                  ],
                ),
              ),
      ),
    );
  }
}

class _ConversationTile extends ConsumerWidget {
  const _ConversationTile({required this.conversation});

  final Conversation conversation;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final c = conversation;
    final title = c.title ?? 'Conversation';
    final at = c.updatedAt?.toLocal();
    return ListTile(
      leading: const Icon(Icons.forum_outlined),
      title: Text(title, maxLines: 2, overflow: TextOverflow.ellipsis),
      subtitle: at == null
          ? null
          : Text(DateFormatter.dayHeader(at, DateTime.now())),
      onTap: () => context.push(RoutePaths.chat(c.id)),
      trailing: IconButton(
        tooltip: 'Delete $title',
        icon: const Icon(Icons.delete_outline),
        onPressed: () async {
          final messenger = ScaffoldMessenger.of(context);
          final ok = await showDialog<bool>(
            context: context,
            builder: (dialog) => AlertDialog(
              title: const Text('Delete this conversation?'),
              content: const Text('Your records aren\u2019t affected.'),
              actions: [
                TextButton(
                  onPressed: () => Navigator.pop(dialog, false),
                  child: const Text('Keep it'),
                ),
                TextButton(
                  onPressed: () => Navigator.pop(dialog, true),
                  child: const Text('Delete'),
                ),
              ],
            ),
          );
          if (ok != true) return;
          try {
            await ref.read(coachActionsProvider).delete(c.id);
          } on AppFailure catch (f) {
            messenger.showSnackBar(SnackBar(content: Text(f.message)));
          }
        },
      ),
    );
  }
}
