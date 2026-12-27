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
import '../providers/savings_providers.dart';

/// Task 11.6.3: a goal to save towards.
class NewSavingsGoalPage extends ConsumerStatefulWidget {
  const NewSavingsGoalPage({super.key});

  @override
  ConsumerState<NewSavingsGoalPage> createState() => _NewSavingsGoalPageState();
}

class _NewSavingsGoalPageState extends ConsumerState<NewSavingsGoalPage> {
  final _form = GlobalKey<FormState>();
  final _name = TextEditingController();
  final _target = TextEditingController();
  DateTime? _date;
  bool _busy = false;
  String? _error;

  CurrencyInfo get _currency {
    final accounts = ref.read(accountsProvider).value ?? const [];
    return Currencies.of(
      accounts.firstOrNull?.currency ?? AppConstants.defaultCurrency,
    );
  }

  @override
  void dispose() {
    _name.dispose();
    _target.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    setState(() => _error = null);
    if (!_form.currentState!.validate()) return;
    final currency = _currency;
    setState(() => _busy = true);
    try {
      await ref
          .read(savingsActionsProvider)
          .create(
            name: _name.text,
            targetMinor: Validators.parseAmount(
              _target.text,
              decimals: currency.decimals,
            )!,
            currency: currency.code,
            targetDate: _date,
          );
      if (!mounted) return;
      HapticFeedback.selectionClick();
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(const SnackBar(content: Text('Goal added')));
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
      appBar: AppBar(title: const Text('New goal')),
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
                    label: 'What are you saving for?',
                    hint: 'School fees',
                    controller: _name,
                    enabled: !_busy,
                    validator: Validators.all([
                      Validators.required('Enter a name.'),
                      Validators.maxLength(100),
                    ]),
                  ),
                  const SizedBox(height: AppSpacing.lg),
                  AppTextField(
                    label: 'Target',
                    hint: '0.00',
                    prefixText: _currency.symbol,
                    controller: _target,
                    enabled: !_busy,
                    keyboardType: const TextInputType.numberWithOptions(
                      decimal: true,
                    ),
                    validator: Validators.amount(decimals: _currency.decimals),
                  ),
                  const SizedBox(height: AppSpacing.lg),
                  OptionalDateField(
                    label: 'By when? (optional)',
                    value: _date,
                    enabled: !_busy,
                    firstDate: now,
                    lastDate: DateTime(now.year + 30),
                    onChanged: (d) => setState(() => _date = d),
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
                      label: 'Add goal',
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
