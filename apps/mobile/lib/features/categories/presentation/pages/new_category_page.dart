import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../../app/theme/app_spacing.dart';
import '../../../../core/errors/app_failure.dart';
import '../../../../core/utils/validators.dart';
import '../../../../shared/widgets/app_text_field.dart';
import '../../domain/category.dart';
import '../providers/category_providers.dart';

/// Task 11.3.4: make a category of your own. Pops with the new
/// [Category] so the form that opened it can select it.
class NewCategoryPage extends ConsumerStatefulWidget {
  const NewCategoryPage({super.key, this.kind = CategoryKind.expense});

  final CategoryKind kind;

  @override
  ConsumerState<NewCategoryPage> createState() => _NewCategoryPageState();
}

class _NewCategoryPageState extends ConsumerState<NewCategoryPage> {
  final _form = GlobalKey<FormState>();
  final _name = TextEditingController();
  late CategoryKind _kind = widget.kind;
  String _icon = 'label';
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    _name.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    setState(() => _error = null);
    if (!_form.currentState!.validate()) return;
    setState(() => _busy = true);
    try {
      final c = await ref
          .read(categoryActionsProvider)
          .create(name: _name.text.trim(), kind: _kind, iconName: _icon);
      if (mounted) context.pop(c);
    } on AppFailure catch (f) {
      if (mounted) setState(() => _error = f.message);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    return Scaffold(
      appBar: AppBar(title: const Text('New category')),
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
                  AppTextField(
                    label: 'Name',
                    hint: 'Pets',
                    controller: _name,
                    enabled: !_busy,
                    validator: Validators.all([
                      Validators.required('Enter a name.'),
                      Validators.maxLength(50),
                    ]),
                  ),
                  const SizedBox(height: AppSpacing.lg),
                  Text('For', style: Theme.of(context).textTheme.labelLarge),
                  const SizedBox(height: AppSpacing.sm),
                  SegmentedButton<CategoryKind>(
                    segments: const [
                      ButtonSegment(
                        value: CategoryKind.expense,
                        label: Text('Money out'),
                      ),
                      ButtonSegment(
                        value: CategoryKind.income,
                        label: Text('Money in'),
                      ),
                    ],
                    selected: {_kind},
                    onSelectionChanged: _busy
                        ? null
                        : (s) => setState(() => _kind = s.first),
                  ),
                  const SizedBox(height: AppSpacing.lg),
                  Text('Icon', style: Theme.of(context).textTheme.labelLarge),
                  const SizedBox(height: AppSpacing.sm),
                  Wrap(
                    spacing: AppSpacing.sm,
                    runSpacing: AppSpacing.sm,
                    children: [
                      for (final MapEntry(key: name, value: icon)
                          in categoryIcons.entries)
                        IconButton(
                          tooltip: name.replaceAll('_', ' '),
                          isSelected: name == _icon,
                          style: IconButton.styleFrom(
                            backgroundColor: name == _icon
                                ? scheme.primaryContainer
                                : null,
                          ),
                          onPressed: _busy
                              ? null
                              : () => setState(() => _icon = name),
                          icon: Icon(icon),
                        ),
                    ],
                  ),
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
                      label: 'Add category',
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
