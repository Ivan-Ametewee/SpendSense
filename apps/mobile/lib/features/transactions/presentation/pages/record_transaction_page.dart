import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../../app/router/route_names.dart';
import '../../../../app/theme/app_spacing.dart';
import '../../../../core/constants/app_constants.dart';
import '../../../../core/errors/app_failure.dart';
import '../../../../core/utils/ids.dart';
import '../../../../core/utils/validators.dart';
import '../../../../shared/widgets/app_text_field.dart';
import '../../../../shared/widgets/state_views.dart';
import '../../../accounts/domain/account.dart';
import '../../../accounts/presentation/providers/account_providers.dart';
import '../../../categories/domain/category.dart';
import '../../../categories/presentation/providers/category_providers.dart';
import '../../domain/transaction.dart';
import '../../domain/transaction_filter.dart';
import '../providers/transaction_providers.dart';
import '../widgets/entry_fields.dart';

/// What the Record screen enters.
enum EntryKind { expense, income, transfer }

/// Tasks 11.2.6-11.2.12: record an expense, income or transfer.
class RecordTransactionPage extends ConsumerWidget {
  const RecordTransactionPage({super.key, this.kind = EntryKind.expense});

  final EntryKind kind;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final accounts = ref.watch(accountsProvider);
    return Scaffold(
      appBar: AppBar(title: const Text('Record')),
      body: AsyncStateView<List<Account>>(
        value: accounts,
        onRetry: () => ref.invalidate(accountsProvider),
        isEmpty: (l) => !l.any((a) => a.isActive),
        empty: EmptyState(
          icon: Icons.account_balance_wallet_outlined,
          message: 'Add an account first, so we know where the money is.',
          actionLabel: 'Add account',
          onAction: () => context.push(RoutePaths.newAccount),
        ),
        data: (l) => _EntryForm(
          initialKind: kind,
          accounts: l.where((a) => a.isActive).toList(),
        ),
      ),
    );
  }
}

class _EntryForm extends ConsumerStatefulWidget {
  const _EntryForm({required this.initialKind, required this.accounts});

  final EntryKind initialKind;
  final List<Account> accounts;

  @override
  ConsumerState<_EntryForm> createState() => _EntryFormState();
}

class _EntryFormState extends ConsumerState<_EntryForm> {
  final _form = GlobalKey<FormState>();
  final _amount = TextEditingController();
  final _note = TextEditingController();
  late EntryKind _kind = widget.initialKind;
  late String? _accountId = widget.accounts.first.id;
  String? _toAccountId;
  String? _categoryId;
  DateTime _date = DateTime.now();
  bool _busy = false;
  String? _error;

  /// One key per entry: a retry after a timeout can't record it twice.
  String _key = newUuid();

  CurrencyInfo get _currency => Currencies.of(
    widget.accounts.firstWhere((a) => a.id == _accountId).currency,
  );

  @override
  void dispose() {
    _amount.dispose();
    _note.dispose();
    super.dispose();
  }

  void _setKind(EntryKind k) => setState(() {
    _kind = k;
    _categoryId = null;
    _error = null;
    _key = newUuid();
  });

  Future<void> _save() async {
    setState(() => _error = null);
    if (!_form.currentState!.validate()) return;
    final minor = Validators.parseAmount(
      _amount.text,
      decimals: _currency.decimals,
    )!;
    final actions = ref.read(transactionActionsProvider);
    setState(() => _busy = true);
    try {
      if (_kind == EntryKind.transfer) {
        await actions.transfer(
          fromAccountId: _accountId!,
          toAccountId: _toAccountId!,
          amountMinor: minor,
          currency: _currency.code,
          date: _date,
          description: _note.text,
          key: _key,
        );
      } else {
        await actions.create(
          NewTransaction(
            type: _kind == EntryKind.income
                ? TransactionType.income
                : TransactionType.expense,
            accountId: _accountId!,
            amountMinor: minor,
            currency: _currency.code,
            date: _date,
            categoryId: _categoryId,
            description: _note.text,
          ),
          key: _key,
        );
      }
      if (!mounted) return;
      HapticFeedback.selectionClick();
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(switch (_kind) {
            EntryKind.expense => 'Expense recorded',
            EntryKind.income => 'Income recorded',
            EntryKind.transfer => 'Transfer recorded',
          }),
        ),
      );
      context.pop();
    } on AppFailure catch (f) {
      if (mounted) setState(() => _error = f.message);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final categories =
        (ref.watch(categoriesProvider).value ?? const <Category>[])
            .where(
              (c) =>
                  c.kind ==
                  (_kind == EntryKind.income
                      ? CategoryKind.income
                      : CategoryKind.expense),
            )
            .toList();
    final transfer = _kind == EntryKind.transfer;
    return Form(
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
                SegmentedButton<EntryKind>(
                  segments: const [
                    ButtonSegment(
                      value: EntryKind.expense,
                      label: Text('Expense'),
                    ),
                    ButtonSegment(
                      value: EntryKind.income,
                      label: Text('Income'),
                    ),
                    ButtonSegment(
                      value: EntryKind.transfer,
                      label: Text('Transfer'),
                    ),
                  ],
                  selected: {_kind},
                  onSelectionChanged: _busy ? null : (s) => _setKind(s.first),
                ),
                const SizedBox(height: AppSpacing.xl),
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
                  label: transfer ? 'From' : 'Account',
                  accounts: widget.accounts,
                  value: _accountId,
                  enabled: !_busy,
                  onChanged: (id) => setState(() => _accountId = id),
                  validator: (id) => id == null ? 'Choose an account.' : null,
                ),
                if (transfer) ...[
                  const SizedBox(height: AppSpacing.lg),
                  AccountPicker(
                    key: const ValueKey('to'),
                    label: 'To',
                    accounts: widget.accounts,
                    value: _toAccountId,
                    enabled: !_busy,
                    onChanged: (id) => setState(() => _toAccountId = id),
                    validator: (id) => id == null
                        ? 'Choose where the money went.'
                        : id == _accountId
                        ? 'Choose a different account to move money to.'
                        : null,
                  ),
                ],
                const SizedBox(height: AppSpacing.lg),
                AppTextField(
                  label: 'Note (optional)',
                  controller: _note,
                  enabled: !_busy,
                  validator: Validators.maxLength(200),
                ),
                const SizedBox(height: AppSpacing.lg),
                DateField(
                  value: _date,
                  enabled: !_busy,
                  onChanged: (d) => setState(() => _date = d),
                ),
                if (!transfer && categories.isNotEmpty) ...[
                  const SizedBox(height: AppSpacing.lg),
                  CategoryChips(
                    categories: categories,
                    selectedId: _categoryId,
                    enabled: !_busy,
                    onChanged: (id) => setState(() => _categoryId = id),
                  ),
                ],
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
                    label: switch (_kind) {
                      EntryKind.expense => 'Record expense',
                      EntryKind.income => 'Record income',
                      EntryKind.transfer => 'Record transfer',
                    },
                    busy: _busy,
                    onPressed: _save,
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    );
  }
}
