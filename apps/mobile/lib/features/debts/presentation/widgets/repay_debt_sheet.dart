import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../../app/theme/app_spacing.dart';
import '../../../../core/constants/app_constants.dart';
import '../../../../core/errors/app_failure.dart';
import '../../../../core/formatting/money_formatter.dart';
import '../../../../core/utils/ids.dart';
import '../../../../core/utils/validators.dart';
import '../../../../shared/widgets/app_text_field.dart';
import '../../../accounts/presentation/providers/account_providers.dart';
import '../../../transactions/presentation/widgets/entry_fields.dart';
import '../../domain/debt.dart';
import '../providers/debt_providers.dart';

/// Task 11.6.8: record a repayment, either way.
Future<void> showRepayDebtSheet(BuildContext context, Debt debt) =>
    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (_) => RepayDebtSheet(debt: debt),
    );

class RepayDebtSheet extends ConsumerStatefulWidget {
  const RepayDebtSheet({super.key, required this.debt});

  final Debt debt;

  @override
  ConsumerState<RepayDebtSheet> createState() => _RepayDebtSheetState();
}

class _RepayDebtSheetState extends ConsumerState<RepayDebtSheet> {
  final _form = GlobalKey<FormState>();
  final _amount = TextEditingController();
  String? _accountId;
  DateTime _date = DateTime.now();
  bool _busy = false;
  String? _error;
  final _key = newUuid();

  CurrencyInfo get _currency => Currencies.of(widget.debt.outstanding.currency);
  bool get _owed => widget.debt.kind == DebtKind.owed;

  @override
  void dispose() {
    _amount.dispose();
    super.dispose();
  }

  String? _notMoreThanOutstanding(String? v) {
    final error = Validators.amount(decimals: _currency.decimals)(v);
    if (error != null) return error;
    final minor = Validators.parseAmount(v!, decimals: _currency.decimals)!;
    return minor > widget.debt.outstanding.minor
        ? 'Only ${MoneyFormatter.format(widget.debt.outstanding)} is left.'
        : null;
  }

  Future<void> _save() async {
    if (!_form.currentState!.validate()) return;
    final minor = Validators.parseAmount(
      _amount.text,
      decimals: _currency.decimals,
    )!;
    final messenger = ScaffoldMessenger.of(context);
    final navigator = Navigator.of(context);
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await ref
          .read(debtActionsProvider)
          .pay(
            widget.debt.id,
            amountMinor: minor,
            currency: _currency.code,
            accountId: _accountId!,
            at: _date,
            key: _key,
          );
      HapticFeedback.selectionClick();
      navigator.pop();
      messenger.showSnackBar(
        const SnackBar(content: Text('Repayment recorded')),
      );
    } on AppFailure catch (f) {
      if (mounted) setState(() => _error = f.message);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final d = widget.debt;
    final currency = d.outstanding.currency;
    final accounts = (ref.watch(accountsProvider).value ?? const [])
        .where((a) => a.isActive && a.currency == currency)
        .toList();
    _accountId ??= accounts.firstOrNull?.id;
    final theme = Theme.of(context);
    return Padding(
      padding: EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(context).bottom),
      child: SafeArea(
        child: Form(
          key: _form,
          child: ListView(
            shrinkWrap: true,
            padding: AppSpacing.screen.copyWith(bottom: AppSpacing.lg),
            children: [
              Text(d.name, style: theme.textTheme.titleMedium),
              const SizedBox(height: AppSpacing.xs),
              Text(
                '${MoneyFormatter.format(d.outstanding)} left of '
                '${MoneyFormatter.format(d.principal)}.',
                style: theme.textTheme.bodyMedium,
              ),
              const SizedBox(height: AppSpacing.lg),
              if (accounts.isEmpty)
                Text(
                  'Add a $currency account to record this.',
                  style: theme.textTheme.bodyMedium,
                )
              else ...[
                AppTextField(
                  label: _owed ? 'Amount you paid' : 'Amount paid back',
                  hint: '0.00',
                  prefixText: _currency.symbol,
                  controller: _amount,
                  enabled: !_busy,
                  keyboardType: const TextInputType.numberWithOptions(
                    decimal: true,
                  ),
                  validator: _notMoreThanOutstanding,
                ),
                const SizedBox(height: AppSpacing.lg),
                AccountPicker(
                  label: _owed ? 'Paid from' : 'Received into',
                  accounts: accounts,
                  value: _accountId,
                  enabled: !_busy,
                  onChanged: (id) => setState(() => _accountId = id),
                  validator: (id) => id == null ? 'Choose an account.' : null,
                ),
                const SizedBox(height: AppSpacing.lg),
                DateField(
                  value: _date,
                  enabled: !_busy,
                  onChanged: (v) => setState(() => _date = v),
                ),
                const SizedBox(height: AppSpacing.xl),
                if (_error != null) ...[
                  InlineError(_error!),
                  const SizedBox(height: AppSpacing.md),
                ],
                SubmitButton(
                  label: 'Record repayment',
                  busy: _busy,
                  onPressed: _save,
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }
}
