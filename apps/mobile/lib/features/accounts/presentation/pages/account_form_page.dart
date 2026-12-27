import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../../app/theme/app_spacing.dart';
import '../../../../core/constants/app_constants.dart';
import '../../../../core/errors/app_failure.dart';
import '../../../../core/utils/validators.dart';
import '../../../../shared/enums/account_type.dart';
import '../../../../shared/widgets/app_text_field.dart';
import '../../../../shared/widgets/selectable_tile.dart';
import '../../../../shared/widgets/state_views.dart';
import '../../domain/account.dart';
import '../providers/account_providers.dart';

/// Tasks 11.1.5-11.1.7: add an account, or rename an existing one.
class AccountFormPage extends ConsumerStatefulWidget {
  const AccountFormPage({super.key, this.existing});

  /// Null to add a new account.
  final Account? existing;

  @override
  ConsumerState<AccountFormPage> createState() => _AccountFormPageState();
}

class _AccountFormPageState extends ConsumerState<AccountFormPage> {
  final _form = GlobalKey<FormState>();
  late final _name = TextEditingController(text: widget.existing?.name);
  final _balance = TextEditingController();
  late AccountType _type = widget.existing?.type ?? AccountType.mobileMoney;
  bool _busy = false;
  String? _error;

  bool get _editing => widget.existing != null;
  CurrencyInfo get _currency =>
      Currencies.of(widget.existing?.currency ?? AppConstants.defaultCurrency);

  @override
  void dispose() {
    _name.dispose();
    _balance.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    setState(() => _error = null);
    if (!_form.currentState!.validate()) return;
    setState(() => _busy = true);
    final actions = ref.read(accountActionsProvider);
    try {
      if (_editing) {
        await actions.update(widget.existing!.id, name: _name.text);
      } else {
        await actions.create(
          name: _name.text,
          type: _type,
          currency: _currency.code,
          openingBalanceMinor: Validators.parseAmount(
            _balance.text,
            decimals: _currency.decimals,
          )!,
        );
      }
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(_editing ? 'Changes saved' : 'Account added')),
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
    final muted = Theme.of(context).textTheme.bodyMedium?.copyWith(
      color: Theme.of(context).colorScheme.onSurfaceVariant,
    );
    return Scaffold(
      appBar: AppBar(title: Text(_editing ? 'Edit account' : 'Add account')),
      body: Form(
        key: _form,
        child: ListView(
          padding: AppSpacing.screen.copyWith(
            top: AppSpacing.lg,
            bottom: AppSpacing.xl,
          ),
          children: [
            AppTextField(
              label: 'Account name',
              controller: _name,
              enabled: !_busy,
              validator: Validators.all([
                Validators.required('Give the account a name.'),
                Validators.maxLength(100),
              ]),
            ),
            const SizedBox(height: AppSpacing.xl),
            if (_editing)
              Text(
                '${_type.label} · ${_currency.code}. The type, currency and '
                "opening balance can't change after an account is added.",
                style: muted,
              )
            else ...[
              AppTextField(
                label: 'Current balance',
                hint: '0.00',
                prefixText: _currency.symbol,
                controller: _balance,
                enabled: !_busy,
                keyboardType: const TextInputType.numberWithOptions(
                  decimal: true,
                ),
                validator: Validators.amount(
                  allowZero: true,
                  decimals: _currency.decimals,
                ),
              ),
              const SizedBox(height: AppSpacing.sm),
              Text('Enter 0 if it is empty.', style: muted),
              const SizedBox(height: AppSpacing.xl),
              Text('Type', style: Theme.of(context).textTheme.labelLarge),
              const SizedBox(height: AppSpacing.sm),
              for (final t in AccountType.values)
                SelectableTile(
                  title: t.label,
                  icon: t.icon,
                  selected: t == _type,
                  onTap: _busy ? null : () => setState(() => _type = t),
                ),
            ],
          ],
        ),
      ),
      bottomNavigationBar: SafeArea(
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
                label: _editing ? 'Save changes' : 'Add account',
                busy: _busy,
                onPressed: _save,
              ),
            ],
          ),
        ),
      ),
    );
  }
}

/// Loads the account, then shows the edit form (route entry point).
class EditAccountPage extends ConsumerWidget {
  const EditAccountPage({super.key, required this.accountId});

  final String accountId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final account = ref.watch(accountProvider(accountId));
    return account.maybeWhen(
      data: (a) => AccountFormPage(existing: a),
      orElse: () => Scaffold(
        appBar: AppBar(title: const Text('Edit account')),
        body: account.hasError
            ? ErrorState(
                error: account.error!,
                onRetry: () => ref.invalidate(accountProvider(accountId)),
              )
            : const Center(child: CircularProgressIndicator()),
      ),
    );
  }
}
