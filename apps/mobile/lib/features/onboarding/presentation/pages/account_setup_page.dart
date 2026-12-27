import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../../app/router/route_names.dart';
import '../../../../app/theme/app_spacing.dart';
import '../../../../core/utils/validators.dart';
import '../../../../shared/enums/account_type.dart';
import '../../../../shared/widgets/app_text_field.dart';
import '../../../../shared/widgets/selectable_tile.dart';
import '../providers/onboarding_providers.dart';
import '../widgets/onboarding_step.dart';

/// Task 10.3.4: the first account (name and kind).
class AccountSetupPage extends ConsumerStatefulWidget {
  const AccountSetupPage({super.key});

  @override
  ConsumerState<AccountSetupPage> createState() => _AccountSetupPageState();
}

class _AccountSetupPageState extends ConsumerState<AccountSetupPage> {
  final _form = GlobalKey<FormState>();
  late final _name = TextEditingController(
    text: ref.read(onboardingDraftProvider).accountName,
  );
  late AccountType _type = ref.read(onboardingDraftProvider).accountType;

  static const _examples = {
    AccountType.mobileMoney: 'e.g. MTN MoMo',
    AccountType.cash: 'e.g. Wallet',
    AccountType.bank: 'e.g. GCB current account',
    AccountType.savings: 'e.g. Emergency fund',
    AccountType.other: 'e.g. Susu',
  };

  @override
  void dispose() {
    _name.dispose();
    super.dispose();
  }

  void _continue() {
    if (!_form.currentState!.validate()) return;
    ref
        .read(onboardingDraftProvider.notifier)
        .setAccount(name: _name.text.trim(), type: _type);
    context.push(RoutePaths.onboardingBalance);
  }

  @override
  Widget build(BuildContext context) {
    return OnboardingStep(
      step: 3,
      title: 'Add an account you use',
      subtitle: 'Start with the one you use most. You can add others later.',
      actionLabel: 'Continue',
      onAction: _continue,
      children: [
        Form(
          key: _form,
          child: AppTextField(
            label: 'Account name',
            hint: _examples[_type],
            controller: _name,
            validator: Validators.all([
              Validators.required('Give the account a name.'),
              Validators.maxLength(100),
            ]),
            textInputAction: TextInputAction.done,
            onSubmitted: (_) => _continue(),
          ),
        ),
        const SizedBox(height: AppSpacing.xl),
        Text('Type', style: Theme.of(context).textTheme.labelLarge),
        const SizedBox(height: AppSpacing.sm),
        for (final t in AccountType.values)
          SelectableTile(
            title: t.label,
            icon: t.icon,
            selected: t == _type,
            onTap: () => setState(() => _type = t),
          ),
      ],
    );
  }
}
