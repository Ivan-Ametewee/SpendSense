import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../../app/theme/app_spacing.dart';
import '../../../../core/constants/app_constants.dart';
import '../../../../core/errors/app_failure.dart';
import '../../../../core/utils/ids.dart';
import '../../../../core/utils/validators.dart';
import '../../../../shared/enums/account_type.dart';
import '../../../../shared/widgets/app_text_field.dart';
import '../../../accounts/domain/account.dart';
import '../../../accounts/presentation/providers/account_providers.dart';
import '../../../transactions/presentation/widgets/entry_fields.dart';
import '../../domain/savings_goal.dart';
import '../providers/savings_providers.dart';

/// Task 11.6.4: put money towards a goal. It moves between two of your
/// accounts, so your total doesn't change.
Future<void> showContributeSheet(BuildContext context, SavingsGoal goal) =>
    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (_) => ContributeSheet(goal: goal),
    );

class ContributeSheet extends ConsumerStatefulWidget {
  const ContributeSheet({super.key, required this.goal});

  final SavingsGoal goal;

  @override
  ConsumerState<ContributeSheet> createState() => _ContributeSheetState();
}

class _ContributeSheetState extends ConsumerState<ContributeSheet> {
  final _form = GlobalKey<FormState>();
  final _amount = TextEditingController();
  String? _fromId;
  String? _toId;
  DateTime _date = DateTime.now();
  bool _busy = false;
  String? _error;
  final _key = newUuid();

  CurrencyInfo get _currency => Currencies.of(widget.goal.target.currency);

  @override
  void dispose() {
    _amount.dispose();
    super.dispose();
  }

  /// Into a savings account if there is one; from anything else.
  void _defaults(List<Account> accounts) {
    if (_toId != null || accounts.length < 2) return;
    final savings = accounts.where((a) => a.type == AccountType.savings);
    _toId = (savings.firstOrNull ?? accounts.last).id;
    _fromId = accounts.firstWhere((a) => a.id != _toId).id;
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
          .read(savingsActionsProvider)
          .contribute(
            widget.goal.id,
            amountMinor: minor,
            currency: _currency.code,
            fromAccountId: _fromId!,
            toAccountId: _toId!,
            at: _date,
            key: _key,
          );
      HapticFeedback.selectionClick();
      navigator.pop();
      messenger.showSnackBar(const SnackBar(content: Text('Savings added')));
    } on AppFailure catch (f) {
      if (mounted) setState(() => _error = f.message);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final currency = widget.goal.target.currency;
    final accounts = (ref.watch(accountsProvider).value ?? const [])
        .where((a) => a.isActive && a.currency == currency)
        .toList();
    _defaults(accounts);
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
              Text(
                'Save towards ${widget.goal.name}',
                style: theme.textTheme.titleMedium,
              ),
              const SizedBox(height: AppSpacing.xs),
              Text(
                'The money moves between your accounts, so your total '
                'stays the same.',
                style: theme.textTheme.bodyMedium,
              ),
              const SizedBox(height: AppSpacing.lg),
              if (accounts.length < 2)
                Text(
                  'Add a savings account (or any second $currency account) '
                  'to move money into.',
                  style: theme.textTheme.bodyMedium,
                )
              else ...[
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
                AccountPicker(
                  label: 'From',
                  accounts: accounts,
                  value: _fromId,
                  enabled: !_busy,
                  onChanged: (id) => setState(() => _fromId = id),
                  validator: (id) => id == null ? 'Choose an account.' : null,
                ),
                const SizedBox(height: AppSpacing.lg),
                AccountPicker(
                  label: 'Into',
                  accounts: accounts,
                  value: _toId,
                  enabled: !_busy,
                  onChanged: (id) => setState(() => _toId = id),
                  validator: (id) => id == null
                      ? 'Choose an account.'
                      : id == _fromId
                      ? 'Choose a different account to save into.'
                      : null,
                ),
                const SizedBox(height: AppSpacing.lg),
                DateField(
                  value: _date,
                  enabled: !_busy,
                  onChanged: (d) => setState(() => _date = d),
                ),
                const SizedBox(height: AppSpacing.xl),
                if (_error != null) ...[
                  InlineError(_error!),
                  const SizedBox(height: AppSpacing.md),
                ],
                SubmitButton(
                  label: 'Add to savings',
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
