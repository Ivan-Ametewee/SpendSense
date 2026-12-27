import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../../app/session/session_providers.dart';
import '../../../../core/constants/app_constants.dart';
import '../../../../core/errors/app_failure.dart';
import '../../../../core/utils/validators.dart';
import '../../../../shared/widgets/app_text_field.dart';
import '../providers/onboarding_providers.dart';
import '../widgets/onboarding_step.dart';

/// Task 10.3.5: what's in the account now; finishing sends the setup.
class OpeningBalancePage extends ConsumerStatefulWidget {
  const OpeningBalancePage({super.key});

  @override
  ConsumerState<OpeningBalancePage> createState() => _OpeningBalancePageState();
}

class _OpeningBalancePageState extends ConsumerState<OpeningBalancePage> {
  final _form = GlobalKey<FormState>();
  final _amount = TextEditingController();
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    _amount.dispose();
    super.dispose();
  }

  Future<void> _finish() async {
    setState(() => _error = null);
    if (!_form.currentState!.validate()) return;
    final currency = Currencies.of(ref.read(onboardingDraftProvider).currency);
    final minor = Validators.parseAmount(
      _amount.text,
      decimals: currency.decimals,
    )!;
    ref.read(onboardingDraftProvider.notifier).setOpeningBalance(minor);
    setState(() => _busy = true);
    try {
      await ref
          .read(onboardingRepositoryProvider)
          .complete(ref.read(onboardingDraftProvider));
      ref.read(appSessionProvider).onboarded();
      ref.invalidate(onboardingDraftProvider);
    } on AppFailure catch (f) {
      if (mounted) setState(() => _error = f.message);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final draft = ref.watch(onboardingDraftProvider);
    final currency = Currencies.of(draft.currency);
    return OnboardingStep(
      step: 4,
      title:
          "What's in ${draft.accountName.isEmpty ? 'it' : draft.accountName} now?",
      subtitle:
          'Check the balance and enter it as it is today. Enter 0 if it is empty.',
      actionLabel: 'Finish setup',
      onAction: _finish,
      busy: _busy,
      error: _error,
      children: [
        Form(
          key: _form,
          child: AppTextField(
            label: 'Current balance',
            hint: '0.00',
            prefixText: currency.symbol,
            controller: _amount,
            validator: Validators.amount(
              allowZero: true,
              decimals: currency.decimals,
            ),
            keyboardType: const TextInputType.numberWithOptions(decimal: true),
            textInputAction: TextInputAction.done,
            enabled: !_busy,
            onSubmitted: (_) => _finish(),
          ),
        ),
      ],
    );
  }
}
