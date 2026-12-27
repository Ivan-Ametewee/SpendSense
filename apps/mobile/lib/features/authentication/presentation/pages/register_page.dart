import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../../app/router/route_names.dart';
import '../../../../app/theme/app_spacing.dart';
import '../../../../core/errors/app_failure.dart';
import '../../../../core/utils/validators.dart';
import '../../../../shared/widgets/app_text_field.dart';
import '../../domain/auth_repository.dart';
import '../providers/auth_providers.dart';
import '../widgets/auth_layout.dart';

/// Task 10.2.3: create an account with email and password.
class RegisterPage extends ConsumerStatefulWidget {
  const RegisterPage({super.key});

  @override
  ConsumerState<RegisterPage> createState() => _RegisterPageState();
}

class _RegisterPageState extends ConsumerState<RegisterPage> {
  final _form = GlobalKey<FormState>();
  final _email = TextEditingController();
  final _password = TextEditingController();
  final _confirm = TextEditingController();
  bool _busy = false;
  String? _error;
  String? _confirmSentTo;

  @override
  void dispose() {
    _email.dispose();
    _password.dispose();
    _confirm.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    setState(() => _error = null);
    if (!_form.currentState!.validate()) return;
    setState(() => _busy = true);
    final email = _email.text.trim();
    try {
      final outcome = await ref
          .read(authRepositoryProvider)
          .signUp(email: email, password: _password.text);
      if (!mounted) return;
      if (outcome == SignUpOutcome.signedIn) {
        context.go(RoutePaths.home);
      } else {
        setState(() => _confirmSentTo = email);
      }
    } on AppFailure catch (f) {
      if (mounted) setState(() => _error = f.message);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final sentTo = _confirmSentTo;
    if (sentTo != null) {
      return AuthLayout(
        title: 'Check your email',
        subtitle:
            'We sent a link to $sentTo. Open it to confirm your account, '
            'then sign in.',
        children: [
          FilledButton(
            onPressed: () => context.pushReplacement(RoutePaths.signIn),
            child: const Text('Go to sign in'),
          ),
        ],
      );
    }
    return AuthLayout(
      title: 'Create your account',
      subtitle: 'It takes a minute. Your records stay private to you.',
      children: [
        Form(
          key: _form,
          child: AutofillGroup(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                AppTextField(
                  label: 'Email',
                  controller: _email,
                  validator: Validators.email,
                  keyboardType: TextInputType.emailAddress,
                  textInputAction: TextInputAction.next,
                  autofillHints: const [AutofillHints.email],
                  enabled: !_busy,
                ),
                const SizedBox(height: AppSpacing.lg),
                AppTextField(
                  label: 'Password',
                  hint: 'At least ${Validators.minPasswordLength} characters',
                  controller: _password,
                  validator: Validators.password,
                  obscurable: true,
                  textInputAction: TextInputAction.next,
                  autofillHints: const [AutofillHints.newPassword],
                  enabled: !_busy,
                ),
                const SizedBox(height: AppSpacing.lg),
                AppTextField(
                  label: 'Confirm password',
                  controller: _confirm,
                  validator: Validators.all([
                    Validators.required('Enter your password again.'),
                    Validators.matches(() => _password.text),
                  ]),
                  obscurable: true,
                  textInputAction: TextInputAction.done,
                  enabled: !_busy,
                  onSubmitted: (_) => _submit(),
                ),
              ],
            ),
          ),
        ),
        const SizedBox(height: AppSpacing.xl),
        if (_error != null) ...[
          InlineError(_error!),
          const SizedBox(height: AppSpacing.lg),
        ],
        SubmitButton(label: 'Create account', busy: _busy, onPressed: _submit),
        const SizedBox(height: AppSpacing.md),
        TextButton(
          onPressed: _busy
              ? null
              : () => context.pushReplacement(RoutePaths.signIn),
          child: const Text('Already have an account? Sign in'),
        ),
      ],
    );
  }
}
