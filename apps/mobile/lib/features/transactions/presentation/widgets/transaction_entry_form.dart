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
import '../../../accounts/domain/account.dart';
import '../../../categories/domain/category.dart';
import '../../../categories/presentation/providers/category_providers.dart';
import '../../domain/transaction.dart';
import '../../domain/transaction_filter.dart';
import '../providers/transaction_providers.dart';
import 'entry_fields.dart';

/// What the entry form records.
enum EntryKind { expense, income, transfer }

/// Tasks 11.2.6-11.2.12: the income / expense / transfer form; with
/// [correcting] (11.2.15) it replaces that income or expense instead.
class TransactionEntryForm extends ConsumerStatefulWidget {
  const TransactionEntryForm({
    super.key,
    required this.initialKind,
    required this.accounts,
    this.correcting,
  });

  final EntryKind initialKind;

  /// Active accounts; never empty.
  final List<Account> accounts;
  final Transaction? correcting;

  @override
  ConsumerState<TransactionEntryForm> createState() => _EntryFormState();
}

class _EntryFormState extends ConsumerState<TransactionEntryForm> {
  final _form = GlobalKey<FormState>();
  final _amount = TextEditingController();
  final _note = TextEditingController();
  final _reason = TextEditingController();
  late EntryKind _kind;
  late String? _accountId;
  String? _toAccountId;
  String? _categoryId;
  DateTime _date = DateTime.now();
  bool _busy = false;
  String? _error;

  /// One key per entry: a retry after a timeout can't record it twice.
  String _key = newUuid();

  Transaction? get _old => widget.correcting;

  CurrencyInfo get _currency => Currencies.of(
    widget.accounts.firstWhere((a) => a.id == _accountId).currency,
  );

  @override
  void initState() {
    super.initState();
    final old = _old;
    _kind = old == null
        ? widget.initialKind
        : old.type == TransactionType.income
        ? EntryKind.income
        : EntryKind.expense;
    final ids = widget.accounts.map((a) => a.id);
    _accountId = old != null && ids.contains(old.accountId)
        ? old.accountId
        : widget.accounts.first.id;
    if (old != null) {
      _amount.text = Validators.amountText(
        old.amount.minor,
        decimals: _currency.decimals,
      );
      _note.text = old.description ?? '';
      _categoryId = old.categoryId;
      _date = old.transactionDate.toLocal();
    }
  }

  @override
  void dispose() {
    _amount.dispose();
    _note.dispose();
    _reason.dispose();
    super.dispose();
  }

  void _setKind(EntryKind k) => setState(() {
    _kind = k;
    _categoryId = null;
    _error = null;
    _key = newUuid();
  });

  NewTransaction _entry(int minor) => NewTransaction(
    type: _kind == EntryKind.income
        ? TransactionType.income
        : TransactionType.expense,
    accountId: _accountId!,
    amountMinor: minor,
    currency: _currency.code,
    date: _date,
    categoryId: _categoryId,
    description: _note.text,
  );

  Future<void> _save() async {
    setState(() => _error = null);
    if (!_form.currentState!.validate()) return;
    final minor = Validators.parseAmount(
      _amount.text,
      decimals: _currency.decimals,
    )!;
    final actions = ref.read(transactionActionsProvider);
    setState(() => _busy = true);
    var offline = false;
    try {
      final old = _old;
      if (old != null) {
        final reason = _reason.text.trim();
        await actions.correct(
          old.id,
          _entry(minor),
          reason: reason.isEmpty ? null : reason,
        );
      } else if (_kind == EntryKind.transfer) {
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
        offline =
            await actions.create(_entry(minor), key: _key) ==
            EntryOutcome.savedOffline;
      }
      if (!mounted) return;
      HapticFeedback.selectionClick();
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(
            offline
                ? 'Saved on this phone. It will sync when you\u2019re online.'
                : _old != null
                ? 'Transaction corrected'
                : switch (_kind) {
                    EntryKind.expense => 'Expense recorded',
                    EntryKind.income => 'Income recorded',
                    EntryKind.transfer => 'Transfer recorded',
                  },
          ),
        ),
      );
      context.pop();
    } on AppFailure catch (f) {
      if (mounted) setState(() => _error = f.message);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _newCategory() async {
    final c = await context.push<Category>(
      RoutePaths.newCategory(income: _kind == EntryKind.income),
    );
    if (c == null || !mounted) return;
    final kind = c.kind == CategoryKind.income
        ? EntryKind.income
        : EntryKind.expense;
    // A correction keeps its kind; a new entry follows the category.
    if (kind != _kind) {
      if (_old != null) return;
      _setKind(kind);
    }
    setState(() => _categoryId = c.id);
  }

  String get _submitLabel => _old != null
      ? 'Save correction'
      : switch (_kind) {
          EntryKind.expense => 'Record expense',
          EntryKind.income => 'Record income',
          EntryKind.transfer => 'Record transfer',
        };

  @override
  Widget build(BuildContext context) {
    final wanted = _kind == EntryKind.income
        ? CategoryKind.income
        : CategoryKind.expense;
    final categories =
        (ref.watch(categoriesProvider).value ?? const <Category>[])
            .where((c) => c.kind == wanted)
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
                if (_old == null) ...[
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
                ] else ...[
                  Text(
                    'The original stays in your records, marked as '
                    'reversed, and this replaces it.',
                    style: Theme.of(context).textTheme.bodyMedium,
                  ),
                  const SizedBox(height: AppSpacing.xl),
                ],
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
                if (_old != null) ...[
                  const SizedBox(height: AppSpacing.lg),
                  AppTextField(
                    label: 'Why the change? (optional)',
                    hint: 'Wrong amount',
                    controller: _reason,
                    enabled: !_busy,
                    validator: Validators.maxLength(200),
                  ),
                ],
                if (!transfer) ...[
                  const SizedBox(height: AppSpacing.lg),
                  CategoryChips(
                    categories: categories,
                    selectedId: _categoryId,
                    enabled: !_busy,
                    onChanged: (id) => setState(() => _categoryId = id),
                    onCreate: _newCategory,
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
                    label: _submitLabel,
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
