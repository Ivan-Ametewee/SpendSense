import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../../app/theme/app_spacing.dart';
import '../../../../core/constants/app_constants.dart';
import '../../../../core/errors/app_failure.dart';
import '../../../../core/utils/ids.dart';
import '../../../../core/utils/validators.dart';
import '../../../../shared/widgets/app_text_field.dart';
import '../../../accounts/presentation/providers/account_providers.dart';
import '../../../categories/domain/category.dart';
import '../../../categories/presentation/providers/category_providers.dart';
import '../../../transactions/presentation/widgets/entry_fields.dart';
import '../../domain/expected_income.dart';
import '../providers/income_providers.dart';

/// Task 11.4.6: confirm expected income arrived (or that it won't).
Future<void> showReceiveIncomeSheet(BuildContext context, ExpectedIncome e) =>
    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (_) => ReceiveIncomeSheet(income: e),
    );

class ReceiveIncomeSheet extends ConsumerStatefulWidget {
  const ReceiveIncomeSheet({super.key, required this.income});

  final ExpectedIncome income;

  @override
  ConsumerState<ReceiveIncomeSheet> createState() => _ReceiveIncomeSheetState();
}

class _ReceiveIncomeSheetState extends ConsumerState<ReceiveIncomeSheet> {
  final _form = GlobalKey<FormState>();
  late final _amount = TextEditingController(
    text: Validators.amountText(
      widget.income.amount.minor,
      decimals: _currency.decimals,
    ),
  );
  String? _accountId;
  String? _categoryId;
  DateTime _date = DateTime.now();
  bool _busy = false;
  String? _error;

  /// One key per confirmation, reused on retry.
  final _key = newUuid();

  CurrencyInfo get _currency => Currencies.of(widget.income.amount.currency);

  @override
  void dispose() {
    _amount.dispose();
    super.dispose();
  }

  Future<void> _run(Future<void> Function() action, String done) async {
    final messenger = ScaffoldMessenger.of(context);
    final navigator = Navigator.of(context);
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await action();
      HapticFeedback.selectionClick();
      navigator.pop();
      messenger.showSnackBar(SnackBar(content: Text(done)));
    } on AppFailure catch (f) {
      if (mounted) setState(() => _error = f.message);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _receive() async {
    if (!_form.currentState!.validate()) return;
    final minor = Validators.parseAmount(
      _amount.text,
      decimals: _currency.decimals,
    )!;
    final e = widget.income;
    await _run(
      () => ref
          .read(expectedIncomeActionsProvider)
          .receive(
            e.id,
            accountId: _accountId!,
            receivedMinor: minor == e.amount.minor ? null : minor,
            receivedAt: _date,
            categoryId: _categoryId,
            key: _key,
          ),
      'Income received',
    );
  }

  Future<void> _cancel() async {
    final ok = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Not coming after all?'),
        content: const Text(
          'It stops counting towards what you expect. Nothing is recorded '
          'in your accounts.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context, false),
            child: const Text('Keep it'),
          ),
          TextButton(
            onPressed: () => Navigator.pop(context, true),
            child: const Text('Remove'),
          ),
        ],
      ),
    );
    if (ok != true || !mounted) return;
    await _run(
      () => ref.read(expectedIncomeActionsProvider).cancel(widget.income.id),
      'Expected income removed',
    );
  }

  @override
  Widget build(BuildContext context) {
    final currency = widget.income.amount.currency;
    final accounts = (ref.watch(accountsProvider).value ?? const [])
        .where((a) => a.isActive && a.currency == currency)
        .toList();
    _accountId ??= accounts.firstOrNull?.id;
    final categories =
        (ref.watch(categoriesProvider).value ?? const <Category>[])
            .where((c) => c.kind == CategoryKind.income)
            .toList();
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
              Text(widget.income.title, style: theme.textTheme.titleMedium),
              const SizedBox(height: AppSpacing.xs),
              Text(
                'When it arrives, it is recorded as income in the account '
                'you choose.',
                style: theme.textTheme.bodyMedium,
              ),
              const SizedBox(height: AppSpacing.lg),
              AppTextField(
                label: 'Amount received',
                prefixText: _currency.symbol,
                controller: _amount,
                enabled: !_busy,
                keyboardType: const TextInputType.numberWithOptions(
                  decimal: true,
                ),
                validator: Validators.amount(decimals: _currency.decimals),
              ),
              const SizedBox(height: AppSpacing.lg),
              if (accounts.isEmpty)
                Text(
                  'Add a $currency account to receive this into.',
                  style: theme.textTheme.bodyMedium,
                )
              else
                AccountPicker(
                  label: 'Received into',
                  accounts: accounts,
                  value: _accountId,
                  enabled: !_busy,
                  onChanged: (id) => setState(() => _accountId = id),
                  validator: (id) => id == null ? 'Choose an account.' : null,
                ),
              const SizedBox(height: AppSpacing.lg),
              DateField(
                label: 'Received on',
                value: _date,
                enabled: !_busy,
                onChanged: (d) => setState(() => _date = d),
              ),
              if (categories.isNotEmpty) ...[
                const SizedBox(height: AppSpacing.lg),
                CategoryChips(
                  categories: categories,
                  selectedId: _categoryId,
                  enabled: !_busy,
                  onChanged: (id) => setState(() => _categoryId = id),
                ),
              ],
              const SizedBox(height: AppSpacing.xl),
              if (_error != null) ...[
                InlineError(_error!),
                const SizedBox(height: AppSpacing.md),
              ],
              if (accounts.isNotEmpty)
                SubmitButton(
                  label: 'Confirm received',
                  busy: _busy,
                  onPressed: _receive,
                ),
              const SizedBox(height: AppSpacing.sm),
              TextButton(
                onPressed: _busy ? null : _cancel,
                child: const Text("It's not coming"),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
