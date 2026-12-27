import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../../app/theme/app_spacing.dart';
import '../../../../core/constants/app_constants.dart';
import '../../../../core/errors/app_failure.dart';
import '../../../../core/utils/validators.dart';
import '../../../../shared/models/money.dart';
import '../../../../shared/widgets/app_text_field.dart';
import '../../../../shared/widgets/state_views.dart';
import '../../../accounts/presentation/providers/account_providers.dart';
import '../../../transactions/presentation/widgets/entry_fields.dart';
import '../../data/affordability_repository.dart';
import '../../domain/affordability.dart';
import '../widgets/affordability_result.dart';

/// Task 12.4.1: "Can I afford it?" Checks a purchase against the
/// forecast; nothing is recorded.
class AffordabilityPage extends ConsumerStatefulWidget {
  const AffordabilityPage({super.key});

  @override
  ConsumerState<AffordabilityPage> createState() => _AffordabilityPageState();
}

class _AffordabilityPageState extends ConsumerState<AffordabilityPage> {
  final _form = GlobalKey<FormState>();
  final _amount = TextEditingController();
  final _what = TextEditingController();
  DateTime _date = DateTime.now();
  bool _busy = false;
  Object? _error;
  AffordabilityAssessment? _result;

  @override
  void dispose() {
    _amount.dispose();
    _what.dispose();
    super.dispose();
  }

  Future<void> _check(CurrencyInfo currency) async {
    if (!_form.currentState!.validate()) return;
    FocusScope.of(context).unfocus();
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final r = await ref
          .read(affordabilityRepositoryProvider)
          .assess(
            Money(
              Validators.parseAmount(
                _amount.text,
                decimals: currency.decimals,
              )!,
              currency.code,
            ),
            date: _date,
            description: _what.text.trim().isEmpty ? null : _what.text.trim(),
          );
      if (mounted) setState(() => _result = r);
    } on AppFailure catch (f) {
      if (mounted) setState(() => _error = f);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final currency = Currencies.of(
      (ref.watch(accountsProvider).value ?? const [])
              .where((a) => a.isActive)
              .firstOrNull
              ?.currency ??
          AppConstants.defaultCurrency,
    );
    final today = DateTime.now();
    final result = _result;
    return Scaffold(
      appBar: AppBar(title: const Text('Can I afford it?')),
      body: Form(
        key: _form,
        child: ListView(
          padding: AppSpacing.screen.copyWith(
            top: AppSpacing.lg,
            bottom: AppSpacing.xxxl,
          ),
          children: [
            Text(
              'Check a purchase against your bills and expected income. '
              'Nothing is recorded.',
              style: Theme.of(context).textTheme.bodyLarge,
            ),
            const SizedBox(height: AppSpacing.lg),
            AppTextField(
              label: 'What is it? (optional)',
              controller: _what,
              hint: 'New fridge',
              enabled: !_busy,
            ),
            const SizedBox(height: AppSpacing.lg),
            AppTextField(
              label: 'Price',
              prefixText: currency.symbol,
              controller: _amount,
              enabled: !_busy,
              keyboardType: const TextInputType.numberWithOptions(
                decimal: true,
              ),
              validator: Validators.amount(decimals: currency.decimals),
            ),
            const SizedBox(height: AppSpacing.lg),
            DateField(
              label: 'When would you buy it?',
              value: _date,
              enabled: !_busy,
              firstDate: today,
              lastDate: today.add(const Duration(days: 89)),
              onChanged: (d) => setState(() => _date = d),
            ),
            const SizedBox(height: AppSpacing.xl),
            if (_error case final e?) ...[
              Text(ErrorState.messageFor(e)),
              const SizedBox(height: AppSpacing.md),
            ],
            FilledButton(
              onPressed: _busy ? null : () => _check(currency),
              child: _busy
                  ? const SizedBox.square(
                      dimension: 20,
                      child: CircularProgressIndicator(strokeWidth: 2),
                    )
                  : Text(_error == null ? 'Check' : 'Try again'),
            ),
            if (result != null) ...[
              const SizedBox(height: AppSpacing.xl),
              AffordabilityResult(assessment: result),
            ],
          ],
        ),
      ),
    );
  }
}
