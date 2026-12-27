import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../../core/errors/app_failure.dart';
import '../../../../core/network/network_providers.dart';
import '../../../../core/utils/ids.dart';
import '../../../authentication/presentation/providers/auth_providers.dart';
import '../../data/coach_repository.dart';
import '../../domain/coach.dart';

final coachRepositoryProvider = Provider<CoachRepository>(
  (ref) => ApiCoachRepository(ref.watch(apiClientProvider)),
);

final conversationsProvider = FutureProvider.autoDispose<List<Conversation>>((
  ref,
) {
  ref.watch(currentUserIdProvider);
  return ref.watch(coachRepositoryProvider).conversations();
});

class ChatState {
  const ChatState({
    this.conversationId,
    this.messages = const [],
    this.thinking = false,
    this.error,
  });

  final String? conversationId;
  final List<CoachMessage> messages;

  /// Waiting for the coach's reply (13.1.11; the API doesn't stream).
  final bool thinking;

  /// Why the last question failed (13.1.13).
  final AppFailure? error;
}

/// Task 13.1.4: one chat. Keyed by conversation id; null starts a new one.
class ChatNotifier extends AsyncNotifier<ChatState> {
  ChatNotifier(this.initialId);

  final String? initialId;

  CoachRepository get _repo => ref.read(coachRepositoryProvider);

  @override
  Future<ChatState> build() async {
    ref.watch(currentUserIdProvider);
    final id = initialId;
    if (id == null) return const ChatState();
    return ChatState(
      conversationId: id,
      messages: await ref.watch(coachRepositoryProvider).messages(id),
    );
  }

  /// 13.1.9: shows the question at once, then the reply.
  Future<void> send(String text) async {
    final q = text.trim();
    final s = state.value;
    if (q.isEmpty || s == null || s.thinking) return;
    final mine = CoachMessage(id: newUuid(), role: MessageRole.user, text: q);
    final messages = [...s.messages.where((m) => !m.failed), mine];
    state = AsyncData(
      ChatState(
        conversationId: s.conversationId,
        messages: messages,
        thinking: true,
      ),
    );
    try {
      final (id, reply) = await _repo.chat(q, conversationId: s.conversationId);
      state = AsyncData(
        ChatState(conversationId: id, messages: [...messages, reply]),
      );
      if (s.conversationId == null) ref.invalidate(conversationsProvider);
    } on AppFailure catch (f) {
      state = AsyncData(
        ChatState(
          conversationId: s.conversationId,
          messages: [...messages..removeLast(), mine.copyWith(failed: true)],
          error: f,
        ),
      );
    }
  }

  /// Sends the failed question again.
  Future<void> retry() async {
    final failed = state.value?.messages.where((m) => m.failed).lastOrNull;
    if (failed != null) await send(failed.text);
  }
}

final chatProvider = AsyncNotifierProvider.autoDispose
    .family<ChatNotifier, ChatState, String?>(ChatNotifier.new);

class CoachActions {
  CoachActions(this._ref);

  final Ref _ref;

  Future<void> delete(String id) async {
    await _ref.read(coachRepositoryProvider).delete(id);
    _ref.invalidate(conversationsProvider);
  }
}

final coachActionsProvider = Provider<CoachActions>(CoachActions.new);
