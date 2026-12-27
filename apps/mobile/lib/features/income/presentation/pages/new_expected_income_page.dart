import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../../app/theme/app_spacing.dart';
import '../../../../core/constants/app_constants.dart';
import '../../../../core/errors/app_failure.dart';
import '../../../../core/utils/validators.dart';
import '../../../../shared/widgets/app_text_field.dart';
import '../../../accounts/presentation/providers/account_providers.dart';
import '../../../transactions/presentation/widgets/entry_fields.dart';
import '../../domain/expected_income.dart';
import '../providers/income_providers.dart';

/// Tasks 11.4.4, 11.4.5: add income you expect. Nothing changes in your
/// balances until you confirm it arrived.
class NewExpectedIncomePage extends ConsumerStatefulWidget {
  const NewExpectedIncomePage({super.key});

  @override
  ConsumerState<NewExpectedIncomePage> createState() =>
      _NewExpectedIncomePageState();
}

class _NewExpectedIncomePageState extends ConsumerState<NewExpectedIncomePage> {
  final _form = GlobalKey<FormState>();
  final _what = TextEditingController();
  final _amount = TextEditingController();
  DateTime _date = DateTime.now();
  IncomeConfidence _confidence = IncomeConfidence.medium;
  bool _busy = false;
  String? _error;

  /// The user's accounts' currency (one currency in the MVP).
  CurrencyInfo get _currency {
    final accounts = ref.read(accountsProvider).value ?? const [];
    return Currencies.of(
      accounts.firstOrNull?.currency ?? AppConstants.defaultCurrency,
    );
  }

  @override
  void dispose() {
    _what.dispose();
    _amount.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    setState(() => _error = null);
    if (!_form.currentState!.validate()) return;
    final currency = _currency;
    final minor = Validators.parseAmount(
      _amount.text,
      decimals: currency.decimals,
    )!;
    setState(() => _busy = true);
    try {
      await ref
          .read(expectedIncomeActionsProvider)
          .create(
            amountMinor: minor,
            currency: currency.code,
            expectedDate: _date,
            confidence: _confidence,
            notes: _what.text,
          );
      if (!mounted) return;
      HapticFeedback.selectionClick();
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(const SnackBar(content: Text('Expected income added')));
      context.pop();
    } on AppFailure catch (f) {
      if (mounted) setState(() => _error = f.message);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    ref.watch(accountsProvider);
    final now = DateTime.now();
    return Scaffold(
      appBar: AppBar(title: const Text('Expected income')),
      body: Form(
        key: _form,
        child: Column(
          children: [
            Expanded(
              child: ListView(
                padding: AppSpacing.screen.copyWith(
                  top: AppSpacing.lg,
                  bottom: AppSpacing.xl,
                ),
                children: [
                  AppTextField(
                    label: 'What is it?',
                    hint: 'December salary',
                    controller: _what,
                    enabled: !_busy,
                    validator: Validators.all([
                      Validators.required('Say what the income is.'),
                      Validators.maxLength(200),
                    ]),
                  ),
                  const SizedBox(height: AppSpacing.lg),
                  AppTextField(
                    label: 'Amount',
                    hint: '0.00',
                    prefixText: _currency.symbol,
                    controller: _amount,
                    enabled: !_busy,
                    keyboardType: const TextInputType.numberWithOptions(
                      decimal: true,
                    ),
                    validator: Validators.amount(decimals: _currency.decimals),
                  ),
                  const SizedBox(height: AppSpacing.lg),
                  DateField(
                    label: 'Expected on',
                    value: _date,
                    enabled: !_busy,
                    firstDate: now.subtract(const Duration(days: 90)),
                    lastDate: DateTime(now.year + 2, now.month, now.day),
                    onChanged: (d) => setState(() => _date = d),
                  ),
                  const SizedBox(height: AppSpacing.lg),
                  Text(
                    'How sure are you?',
                    style: Theme.of(context).textTheme.labelLarge,
                  ),
                  const SizedBox(height: AppSpacing.sm),
                  SegmentedButton<IncomeConfidence>(
                    segments: [
                      for (final c in IncomeConfidence.values)
                        ButtonSegment(value: c, label: Text(c.label)),
                    ],
                    selected: {_confidence},
                    onSelectionChanged: _busy
                        ? null
                        : (s) => setState(() => _confidence = s.first),
                  ),
                ],
              ),
            ),
            SafeArea(
              top: false,
              child: Padding(
                padding: const EdgeInsets.all(AppSpacing.lg),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    if (_error != null) ...[
                      InlineError(_error!),
                      const SizedBox(height: AppSpacing.md),
                    ],
                    SubmitButton(
                      label: 'Add expected income',
                      busy: _busy,
                      onPressed: _save,
                    ),
                  ],
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
