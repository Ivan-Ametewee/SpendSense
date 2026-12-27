import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../../app/theme/app_spacing.dart';
import '../../../../shared/widgets/state_views.dart';
import '../providers/coach_providers.dart';
import '../widgets/message_bubble.dart';
import '../widgets/message_input.dart';

/// Questions to start with when a chat is empty.
const starterQuestions = [
  'Can I afford GH₵500 this week?',
  'Will I run short this month?',
  'Where did my money go this month?',
];

/// Task 13.1.6: one conversation with the coach. [conversationId] null
/// starts a new one.
class ChatPage extends ConsumerWidget {
  const ChatPage({super.key, this.conversationId});

  final String? conversationId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final provider = chatProvider(conversationId);
    final chat = ref.watch(provider);
    final notifier = ref.read(provider.notifier);
    final s = chat.value;
    return Scaffold(
      appBar: AppBar(title: const Text('Coach')),
      body: Column(
        children: [
          Expanded(
            child: AsyncStateView<ChatState>(
              value: chat,
              onRetry: () => ref.invalidate(provider),
              data: (s) => _Messages(
                state: s,
                onAsk: notifier.send,
                onRetry: notifier.retry,
              ),
            ),
          ),
          if (s?.error case final e?)
            Padding(
              padding: AppSpacing.screen,
              child: Text(
                e.message,
                style: TextStyle(color: Theme.of(context).colorScheme.error),
              ),
            ),
          MessageInput(
            enabled: s != null && !s.thinking,
            onSend: notifier.send,
          ),
        ],
      ),
    );
  }
}

class _Messages extends StatelessWidget {
  const _Messages({
    required this.state,
    required this.onAsk,
    required this.onRetry,
  });

  final ChatState state;
  final ValueChanged<String> onAsk;
  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) {
    final messages = state.messages;
    if (messages.isEmpty) {
      return ListView(
        padding: AppSpacing.screen.copyWith(top: AppSpacing.xl),
        children: [
          Text(
            'Ask about your money',
            style: Theme.of(context).textTheme.titleMedium,
          ),
          const SizedBox(height: AppSpacing.sm),
          const Text(
            'Answers are worked out from your own records first, then '
            'explained. The figures used are shown with each answer.',
          ),
          const SizedBox(height: AppSpacing.lg),
          FollowUpQuestions(questions: starterQuestions, onAsk: onAsk),
        ],
      );
    }
    final last = messages.last;
    final followUps = !state.thinking && !last.isUser
        ? last.followUps
        : const <String>[];
    // Newest at the bottom, kept in view as messages arrive.
    final items = <Widget>[
      if (state.thinking) const ThinkingBubble(),
      if (followUps.isNotEmpty)
        Padding(
          padding: const EdgeInsets.only(top: AppSpacing.sm),
          child: FollowUpQuestions(questions: followUps, onAsk: onAsk),
        ),
      for (final m in messages.reversed)
        MessageBubble(message: m, onRetry: m.failed ? onRetry : null),
    ];
    return ListView(
      reverse: true,
      padding: AppSpacing.screen.copyWith(
        top: AppSpacing.lg,
        bottom: AppSpacing.lg,
      ),
      children: items,
    );
  }
}
