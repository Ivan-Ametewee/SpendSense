import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../../app/theme/app_spacing.dart';
import '../../../../core/constants/app_constants.dart';
import '../../../../core/errors/app_failure.dart';
import '../../../../core/utils/validators.dart';
import '../../../../shared/widgets/app_text_field.dart';
import '../../../accounts/domain/account.dart';
import '../../../accounts/presentation/providers/account_providers.dart';
import '../../../transactions/presentation/widgets/entry_fields.dart';
import '../../domain/debt.dart';
import '../providers/debt_providers.dart';

/// Task 11.6.7: a debt either way. If the money moved just now, it's
/// recorded through the chosen account too.
class NewDebtPage extends ConsumerStatefulWidget {
  const NewDebtPage({super.key});

  @override
  ConsumerState<NewDebtPage> createState() => _NewDebtPageState();
}

class _NewDebtPageState extends ConsumerState<NewDebtPage> {
  final _form = GlobalKey<FormState>();
  final _name = TextEditingController();
  final _amount = TextEditingController();
  DebtKind _kind = DebtKind.owed;
  DateTime? _due;
  bool _movedNow = false;
  String? _accountId;
  bool _busy = false;
  String? _error;

  List<Account> get _accounts => (ref.read(accountsProvider).value ?? const [])
      .where((a) => a.isActive)
      .toList();

  CurrencyInfo get _currency => Currencies.of(
    _accounts.firstOrNull?.currency ?? AppConstants.defaultCurrency,
  );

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
    setState(() => _busy = true);
    try {
      await ref
          .read(debtActionsProvider)
          .create(
            name: _name.text,
            kind: _kind,
            principalMinor: Validators.parseAmount(
              _amount.text,
              decimals: currency.decimals,
            )!,
            currency: currency.code,
            dueDate: _due,
            accountId: _movedNow ? _accountId : null,
          );
      if (!mounted) return;
      HapticFeedback.selectionClick();
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(const SnackBar(content: Text('Debt added')));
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
    final accounts = _accounts;
    _accountId ??= accounts.firstOrNull?.id;
    final now = DateTime.now();
    final owed = _kind == DebtKind.owed;
    return Scaffold(
      appBar: AppBar(title: const Text('New debt')),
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
                  SegmentedButton<DebtKind>(
                    segments: const [
                      ButtonSegment(value: DebtKind.owed, label: Text('I owe')),
                      ButtonSegment(
                        value: DebtKind.lent,
                        label: Text('Owed to me'),
                      ),
                    ],
                    selected: {_kind},
                    onSelectionChanged: _busy
                        ? null
                        : (s) => setState(() => _kind = s.first),
                  ),
                  const SizedBox(height: AppSpacing.xl),
                  AppTextField(
                    label: owed ? 'Who or what is it?' : 'Who owes you?',
                    hint: owed ? 'Loan from Ama' : 'Kwame',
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
                  OptionalDateField(
                    label: 'Due by (optional)',
                    value: _due,
                    enabled: !_busy,
                    firstDate: DateTime(now.year - 5),
                    lastDate: DateTime(now.year + 30),
                    onChanged: (d) => setState(() => _due = d),
                  ),
                  if (accounts.isNotEmpty) ...[
                    const SizedBox(height: AppSpacing.sm),
                    SwitchListTile(
                      contentPadding: EdgeInsets.zero,
                      title: Text(
                        owed
                            ? 'I received this money just now'
                            : 'I lent this just now',
                      ),
                      subtitle: Text(
                        owed
                            ? 'Adds it to an account. Leave off for an older debt.'
                            : 'Takes it from an account. Leave off for an older debt.',
                      ),
                      value: _movedNow,
                      onChanged: _busy
                          ? null
                          : (v) => setState(() => _movedNow = v),
                    ),
                    if (_movedNow)
                      AccountPicker(
                        label: owed ? 'Into' : 'From',
                        accounts: accounts,
                        value: _accountId,
                        enabled: !_busy,
                        onChanged: (id) => setState(() => _accountId = id),
                        validator: (id) =>
                            id == null ? 'Choose an account.' : null,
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
                      label: 'Add debt',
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
