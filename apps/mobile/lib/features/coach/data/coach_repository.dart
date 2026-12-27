import '../../../core/network/api_client.dart';
import '../../../shared/models/api_response.dart';
import '../domain/coach.dart';

/// Task 13.1.3: AI coach conversations (spec §20).
abstract interface class CoachRepository {
  Future<List<Conversation>> conversations();

  /// 13.1.12: a conversation's messages, oldest first.
  Future<List<CoachMessage>> messages(String conversationId);

  /// 13.1.10: asks the coach; starts a conversation when [conversationId]
  /// is null. Returns the conversation id and the reply.
  Future<(String, CoachMessage)> chat(String message, {String? conversationId});

  Future<void> delete(String conversationId);
}

class ApiCoachRepository implements CoachRepository {
  ApiCoachRepository(this._api);

  final ApiClient _api;

  @override
  Future<List<Conversation>> conversations() async => parseData(
    await _api.get('/ai-coach/conversations'),
    (d) => [
      for (final c in d! as List)
        Conversation.fromJson(c as Map<String, dynamic>),
    ],
  );

  @override
  Future<List<CoachMessage>> messages(String conversationId) async => parseData(
    await _api.get('/ai-coach/conversations/$conversationId/messages'),
    (d) => [
      for (final m in d! as List)
        CoachMessage.fromJson(m as Map<String, dynamic>),
    ],
  );

  @override
  Future<(String, CoachMessage)> chat(
    String message, {
    String? conversationId,
  }) async => parseObject(
    await _api.post(
      '/ai-coach/chat',
      body: {'message': message, 'conversationId': ?conversationId},
    ),
    (json) => (json['conversationId'] as String, CoachMessage.fromChat(json)),
  );

  @override
  Future<void> delete(String conversationId) async {
    await _api.delete('/ai-coach/conversations/$conversationId');
  }
}
