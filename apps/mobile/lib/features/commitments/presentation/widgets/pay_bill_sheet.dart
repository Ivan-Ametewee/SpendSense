import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../../app/theme/app_spacing.dart';
import '../../../../core/constants/app_constants.dart';
import '../../../../core/errors/app_failure.dart';
import '../../../../core/formatting/date_formatter.dart';
import '../../../../core/utils/ids.dart';
import '../../../../core/utils/validators.dart';
import '../../../../shared/widgets/app_text_field.dart';
import '../../../accounts/presentation/providers/account_providers.dart';
import '../../../categories/domain/category.dart';
import '../../../categories/presentation/providers/category_providers.dart';
import '../../../transactions/presentation/widgets/entry_fields.dart';
import '../../domain/commitment.dart';
import '../providers/commitment_providers.dart';

/// Task 11.5.7: confirm a bill was paid.
Future<void> showPayBillSheet(BuildContext context, BillDue bill) =>
    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (_) => PayBillSheet(bill: bill),
    );

class PayBillSheet extends ConsumerStatefulWidget {
  const PayBillSheet({super.key, required this.bill});

  final BillDue bill;

  @override
  ConsumerState<PayBillSheet> createState() => _PayBillSheetState();
}

class _PayBillSheetState extends ConsumerState<PayBillSheet> {
  final _form = GlobalKey<FormState>();
  late final _amount = TextEditingController(
    text: Validators.amountText(
      widget.bill.amount.minor,
      decimals: _currency.decimals,
    ),
  );
  String? _accountId;
  String? _categoryId;
  DateTime _date = DateTime.now();
  bool _busy = false;
  String? _error;

  /// One key per payment, reused on retry.
  final _key = newUuid();

  CurrencyInfo get _currency => Currencies.of(widget.bill.amount.currency);

  @override
  void dispose() {
    _amount.dispose();
    super.dispose();
  }

  Future<void> _pay() async {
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
          .read(commitmentActionsProvider)
          .pay(
            widget.bill.id,
            accountId: _accountId!,
            amountMinor: minor == widget.bill.amount.minor ? null : minor,
            paidAt: _date,
            categoryId: _categoryId,
            key: _key,
          );
      HapticFeedback.selectionClick();
      navigator.pop();
      messenger.showSnackBar(const SnackBar(content: Text('Payment recorded')));
    } on AppFailure catch (f) {
      if (mounted) setState(() => _error = f.message);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final bill = widget.bill;
    final currency = bill.amount.currency;
    final accounts = (ref.watch(accountsProvider).value ?? const [])
        .where((a) => a.isActive && a.currency == currency)
        .toList();
    _accountId ??= accounts.firstOrNull?.id;
    final categories =
        (ref.watch(categoriesProvider).value ?? const <Category>[])
            .where((c) => c.kind == CategoryKind.expense)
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
              Text(bill.name, style: theme.textTheme.titleMedium),
              const SizedBox(height: AppSpacing.xs),
              Text(
                '${DateFormatter.due(bill.dueDate, DateTime.now())}. Paying '
                'records an expense from the account you choose.',
                style: theme.textTheme.bodyMedium,
              ),
              const SizedBox(height: AppSpacing.lg),
              AppTextField(
                label: 'Amount paid',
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
                  'Add a $currency account to pay this from.',
                  style: theme.textTheme.bodyMedium,
                )
              else
                AccountPicker(
                  label: 'Paid from',
                  accounts: accounts,
                  value: _accountId,
                  enabled: !_busy,
                  onChanged: (id) => setState(() => _accountId = id),
                  validator: (id) => id == null ? 'Choose an account.' : null,
                ),
              const SizedBox(height: AppSpacing.lg),
              DateField(
                label: 'Paid on',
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
                  label: 'Record payment',
                  busy: _busy,
                  onPressed: _pay,
                ),
            ],
          ),
        ),
      ),
    );
  }
}
