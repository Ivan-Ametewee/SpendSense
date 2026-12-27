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
import '../../domain/commitment.dart';
import '../providers/commitment_providers.dart';

/// Tasks 11.5.4-11.5.6: add a bill or other regular payment.
class NewCommitmentPage extends ConsumerStatefulWidget {
  const NewCommitmentPage({super.key});

  @override
  ConsumerState<NewCommitmentPage> createState() => _NewCommitmentPageState();
}

class _NewCommitmentPageState extends ConsumerState<NewCommitmentPage> {
  final _form = GlobalKey<FormState>();
  final _name = TextEditingController();
  final _amount = TextEditingController();
  DateTime _date = DateTime.now();
  Recurrence _recurrence = Recurrence.monthly;
  bool _essential = false;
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
    _name.dispose();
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
          .read(commitmentActionsProvider)
          .create(
            name: _name.text,
            amountMinor: minor,
            currency: currency.code,
            recurrence: _recurrence,
            firstDueDate: _date,
            isMandatory: _essential,
          );
      if (!mounted) return;
      HapticFeedback.selectionClick();
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(const SnackBar(content: Text('Bill added')));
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
    final labels = Theme.of(context).textTheme.labelLarge;
    return Scaffold(
      appBar: AppBar(title: const Text('New bill')),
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
                    label: 'Name',
                    hint: 'Rent',
                    controller: _name,
                    enabled: !_busy,
                    validator: Validators.all([
                      Validators.required('Enter a name.'),
                      Validators.maxLength(100),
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
                  Text('How often?', style: labels),
                  const SizedBox(height: AppSpacing.sm),
                  Wrap(
                    spacing: AppSpacing.sm,
                    runSpacing: AppSpacing.sm,
                    children: [
                      for (final r in Recurrence.values)
                        ChoiceChip(
                          label: Text(r.label),
                          selected: r == _recurrence,
                          onSelected: _busy
                              ? null
                              : (_) => setState(() => _recurrence = r),
                        ),
                    ],
                  ),
                  const SizedBox(height: AppSpacing.lg),
                  DateField(
                    label: _recurrence == Recurrence.oneTime
                        ? 'Due on'
                        : 'Next due on',
                    value: _date,
                    enabled: !_busy,
                    firstDate: now.subtract(const Duration(days: 30)),
                    lastDate: DateTime(now.year + 2, now.month, now.day),
                    onChanged: (d) => setState(() => _date = d),
                  ),
                  const SizedBox(height: AppSpacing.sm),
                  SwitchListTile(
                    contentPadding: EdgeInsets.zero,
                    title: const Text('Essential'),
                    subtitle: const Text(
                      'Rent, school fees: things you must pay.',
                    ),
                    value: _essential,
                    onChanged: _busy
                        ? null
                        : (v) => setState(() => _essential = v),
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
                      label: 'Add bill',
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
