import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:spendsense/core/errors/app_failure.dart';
import 'package:spendsense/features/coach/data/coach_repository.dart';
import 'package:spendsense/features/coach/domain/coach.dart';
import 'package:spendsense/features/coach/presentation/providers/coach_providers.dart';
import 'package:spendsense/shared/widgets/data_kind_chip.dart';

import '../../helpers/fake_api.dart';
import '../../helpers/fake_auth_repository.dart';
import '../../helpers/test_app.dart';

Map<String, Object?> _chatJson({
  String id = 'c1',
  String text = 'You can, but it leaves little room before rent.',
  List<String> followUps = const ['What if I wait a week?'],
  Map<String, Object?>? result,
  bool clarify = false,
}) => {
  'conversationId': id,
  'messageId': 'm${DateTime.now().microsecondsSinceEpoch}',
  'intent': 'AFFORDABILITY_CHECK',
  'response': {
    'text': text,
    'type': clarify ? 'CLARIFICATION' : 'FINANCIAL_EXPLANATION',
  },
  'financialResult':
      result ??
      {
        'type': 'AFFORDABILITY',
        'assessmentId': 'a1',
        'status': 'POSSIBLE_WITH_CAUTION',
        'purchaseAmount': '50000',
        'currency': 'GHS',
      },
  'supportingFacts': [
    {
      'id': 'f1',
      'label': 'Available now',
      'value': 'GHS 800.00',
      'kind': 'RECORDED',
    },
    {
      'id': 'f2',
      'label': 'Lowest ahead',
      'value': 'GHS 120.00',
      'kind': 'PROJECTED',
    },
  ],
  'followUpQuestions': followUps,
  'requiresMoreInformation': clarify,
  'missingInformation': [],
  'createdAt': '2027-01-01T10:00:00.000Z',
};

class _FakeCoach implements CoachRepository {
  final list = <Conversation>[];
  final asked = <(String, String?)>[];
  final history = <String, List<CoachMessage>>{};
  AppFailure? failure;
  Completer<void>? gate;
  Map<String, Object?> reply = _chatJson();

  @override
  Future<List<Conversation>> conversations() async => [...list];

  @override
  Future<List<CoachMessage>> messages(String id) async =>
      history[id] ?? const [];

  @override
  Future<(String, CoachMessage)> chat(
    String message, {
    String? conversationId,
  }) async {
    asked.add((message, conversationId));
    await gate?.future;
    final f = failure;
    failure = null;
    if (f != null) throw f;
    final id = conversationId ?? 'c1';
    if (list.every((c) => c.id != id)) {
      list.add(Conversation(id: id, title: message));
    }
    return (id, CoachMessage.fromChat({...reply, 'conversationId': id}));
  }

  @override
  Future<void> delete(String id) async => list.removeWhere((c) => c.id == id);
}

Future<void> _openCoach(
  WidgetTester tester,
  _FakeCoach repo, {
  double textScale = 1,
}) async {
  await tester.pumpWidget(
    testApp(
      auth: FakeAuthRepository(signedIn: true),
      textScale: textScale,
      overrides: [coachRepositoryProvider.overrideWithValue(repo)],
    ),
  );
  await tester.pumpAndSettle();
  await tester.tap(find.text('Coach'));
  await tester.pumpAndSettle();
}

Future<void> _ask(WidgetTester tester, String q) async {
  await tester.enterText(find.byType(TextField), q);
  await tester.pump();
  await tester.tap(find.byTooltip('Send'));
  await tester.pumpAndSettle();
}

Future<void> _newChat(WidgetTester tester) async {
  await tester.tap(find.text('Ask'));
  await tester.pumpAndSettle();
}

void main() {
  group('models (13.1.1-13.1.2)', () {
    test('a chat reply carries facts, follow-ups and its result', () {
      final m = CoachMessage.fromChat(_chatJson());
      expect(m.isUser, isFalse);
      expect(m.facts.map((f) => f.kind), [
        FactKind.recorded,
        FactKind.projected,
      ]);
      expect(m.followUps, ['What if I wait a week?']);
      final r = m.reference! as AffordabilityReference;
      expect(r.purchase!.minor, 50000);
    });

    test('stored messages and other result kinds', () {
      final m = CoachMessage.fromJson({
        'messageId': 'm1',
        'role': 'USER',
        'content': 'Hi',
        'type': null,
        'financialResult': null,
        'supportingFacts': [],
      });
      expect(m.isUser, isTrue);
      expect(m.reference, isNull);
      final f =
          ResultReference.fromJson({
                'type': 'FORECAST',
                'currency': 'GHS',
                'lowestProjectedBalance': '-500',
                'shortfallRisk': true,
                'riskDate': '2027-01-24',
              })!
              as ForecastReference;
      expect(f.lowest!.minor, -500);
      expect(f.riskDate, DateTime(2027, 1, 24));
      expect(ResultReference.fromJson({'type': 'SPENDING'}), isNull);
    });
  });

  test('repository: chat body and history path (13.1.3, 13.1.10)', () async {
    final (api, http) = fakeApi(
      (r) =>
          r.method == 'POST' ? (200, ok(_chatJson())) : (200, ok(<Object>[])),
    );
    final repo = ApiCoachRepository(api);
    final (id, reply) = await repo.chat('Can I?');
    expect(id, 'c1');
    expect(reply.text, startsWith('You can'));
    expect(sentBody(http.requests.first), {'message': 'Can I?'});
    await repo.messages('c1');
    expect(
      http.requests.last.uri.path,
      endsWith('/ai-coach/conversations/c1/messages'),
    );
  });

  testWidgets('empty tab invites a question (13.1.5)', (tester) async {
    await _openCoach(tester, _FakeCoach());
    expect(find.textContaining('Answers use your own records'), findsOneWidget);
  });

  testWidgets(
    'ask: question, thinking, answer with its figures (13.1.6-13.1.11, 13.2)',
    (tester) async {
      final repo = _FakeCoach()..gate = Completer();
      await _openCoach(tester, repo);
      await _newChat(tester);
      expect(find.text('Can I afford GH₵500 this week?'), findsOneWidget);
      await tester.enterText(find.byType(TextField), '  Can I buy shoes?  ');
      await tester.pump();
      await tester.tap(find.byTooltip('Send'));
      await tester.pump();
      expect(find.text('Can I buy shoes?'), findsOneWidget);
      expect(find.text('Checking your numbers…'), findsOneWidget);
      repo.gate!.complete();
      await tester.pumpAndSettle();
      expect(repo.asked.single, ('Can I buy shoes?', null));
      expect(find.text('Checking your numbers…'), findsNothing);
      expect(
        find.text('You can, but it leaves little room before rent.'),
        findsOneWidget,
      );
      expect(find.text('Supporting figures'), findsOneWidget);
      expect(find.text('GHS 800.00'), findsOneWidget);
      expect(find.widgetWithText(DataKindChip, 'Projected'), findsOneWidget);
      expect(find.text('From an affordability check'), findsOneWidget);

      // 13.2.5: a follow-up continues the same conversation.
      await tester.tap(find.text('What if I wait a week?'));
      await tester.pumpAndSettle();
      expect(repo.asked.last, ('What if I wait a week?', 'c1'));
    },
  );

  testWidgets('the result card opens the full check (13.2.4)', (tester) async {
    await _openCoach(tester, _FakeCoach());
    await _newChat(tester);
    await _ask(tester, 'Can I?');
    await tester.tap(find.text('From an affordability check'));
    await tester.pumpAndSettle();
    expect(find.text('Can I afford it?'), findsOneWidget);
  });

  testWidgets(
    'AI unavailable: says so and the question can be sent again (13.1.13)',
    (tester) async {
      final repo = _FakeCoach()
        ..failure = const AppFailure(FailureKind.unavailable);
      await _openCoach(tester, repo);
      await _newChat(tester);
      await _ask(tester, 'Will I run short?');
      expect(
        find.text(AppFailure.defaultMessage(FailureKind.unavailable)),
        findsOneWidget,
      );
      expect(find.text('Not sent. Try again'), findsOneWidget);
      await tester.tap(find.text('Not sent. Try again'));
      await tester.pumpAndSettle();
      expect(repo.asked, hasLength(2));
      expect(find.text('Not sent. Try again'), findsNothing);
      expect(find.text('Will I run short?'), findsOneWidget);
      expect(find.text('Supporting figures'), findsOneWidget);
    },
  );

  testWidgets('history reopens and conversations can be deleted (13.1.12)', (
    tester,
  ) async {
    final repo = _FakeCoach()
      ..list.add(const Conversation(id: 'c9', title: 'Rent in January'))
      ..history['c9'] = [
        const CoachMessage(
          id: 'a',
          role: MessageRole.user,
          text: 'Is rent covered?',
        ),
        const CoachMessage(
          id: 'b',
          role: MessageRole.assistant,
          text: 'Yes, rent is covered.',
          facts: [SupportingFact('Rent', 'GHS 900.00', FactKind.recorded)],
        ),
      ];
    await _openCoach(tester, repo);
    await tester.tap(find.text('Rent in January'));
    await tester.pumpAndSettle();
    expect(find.text('Is rent covered?'), findsOneWidget);
    expect(find.text('Yes, rent is covered.'), findsOneWidget);
    await _ask(tester, 'And next month?');
    expect(repo.asked.single, ('And next month?', 'c9'));

    await tester.pageBack();
    await tester.pumpAndSettle();
    await tester.tap(find.byTooltip('Delete Rent in January'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Delete'));
    await tester.pumpAndSettle();
    expect(repo.list, isEmpty);
    expect(find.text('Rent in January'), findsNothing);
  });

  testWidgets('send is off until there is a question', (tester) async {
    final repo = _FakeCoach();
    await _openCoach(tester, repo);
    await _newChat(tester);
    await tester.tap(find.byTooltip('Send'));
    await tester.pumpAndSettle();
    expect(repo.asked, isEmpty);
  });

  testWidgets('survives 2x text', (tester) async {
    await _openCoach(tester, _FakeCoach(), textScale: 2);
    await _newChat(tester);
    await _ask(tester, 'Can I?');
    expect(tester.takeException(), isNull);
  });
}
