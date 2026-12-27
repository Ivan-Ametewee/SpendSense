import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../../app/theme/app_spacing.dart';
import '../../../../core/constants/app_constants.dart';
import '../../../../core/formatting/date_formatter.dart';
import '../../../../core/utils/validators.dart';
import '../../../../shared/models/money.dart';
import '../../../../shared/widgets/app_text_field.dart';
import '../../../income/presentation/providers/income_providers.dart';
import '../../../transactions/presentation/widgets/entry_fields.dart';
import '../../domain/scenario.dart';

enum WhatIfKind { spend, income, delay }

/// Asks for one hypothetical change (12.3.5-12.3.7) and pops with it.
Future<WhatIf?> showWhatIfEventSheet(BuildContext context, String currency) =>
    showModalBottomSheet<WhatIf>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      builder: (_) => WhatIfEventSheet(currency: currency),
    );

class WhatIfEventSheet extends ConsumerStatefulWidget {
  const WhatIfEventSheet({super.key, required this.currency});

  final String currency;

  @override
  ConsumerState<WhatIfEventSheet> createState() => _WhatIfEventSheetState();
}

const _delayOptions = [3, 7, 14, 30];

class _WhatIfEventSheetState extends ConsumerState<WhatIfEventSheet> {
  final _form = GlobalKey<FormState>();
  final _amount = TextEditingController();
  final _label = TextEditingController();
  var _kind = WhatIfKind.spend;
  DateTime _date = DateTime.now();
  String? _incomeId;
  int _days = 7;

  CurrencyInfo get _currency => Currencies.of(widget.currency);

  @override
  void dispose() {
    _amount.dispose();
    _label.dispose();
    super.dispose();
  }

  void _add(List<({String id, String title})> income) {
    if (!_form.currentState!.validate()) return;
    final label = _label.text.trim().isEmpty ? null : _label.text.trim();
    if (_kind == WhatIfKind.delay) {
      final i = income.firstWhere((x) => x.id == _incomeId);
      Navigator.pop(
        context,
        WhatIfDelay(expectedIncomeId: i.id, days: _days, label: i.title),
      );
      return;
    }
    final money = Money(
      Validators.parseAmount(_amount.text, decimals: _currency.decimals)!,
      widget.currency,
    );
    Navigator.pop(
      context,
      _kind == WhatIfKind.spend
          ? WhatIfExpense(money, _date, label: label)
          : WhatIfIncome(money, _date, label: label),
    );
  }

  @override
  Widget build(BuildContext context) {
    final today = DateTime.now();
    final income = [
      for (final i in ref.watch(openIncomeProvider).value ?? const [])
        if (i.amount.currency == widget.currency)
          (
            id: i.id,
            title: i.title,
            detail: DateFormatter.due(i.expectedDate, today),
          ),
    ];
    _incomeId ??= income.firstOrNull?.id;
    final theme = Theme.of(context);
    final delay = _kind == WhatIfKind.delay;
    return Padding(
      padding: EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(context).bottom),
      child: SafeArea(
        child: Form(
          key: _form,
          child: ListView(
            shrinkWrap: true,
            padding: AppSpacing.screen.copyWith(bottom: AppSpacing.lg),
            children: [
              Text('Add a change', style: theme.textTheme.titleMedium),
              const SizedBox(height: AppSpacing.xs),
              Text(
                'Only for trying out. Nothing is recorded.',
                style: theme.textTheme.bodyMedium,
              ),
              const SizedBox(height: AppSpacing.lg),
              SegmentedButton<WhatIfKind>(
                segments: const [
                  ButtonSegment(value: WhatIfKind.spend, label: Text('Spend')),
                  ButtonSegment(value: WhatIfKind.income, label: Text('Get')),
                  ButtonSegment(
                    value: WhatIfKind.delay,
                    label: Text('Paid late'),
                  ),
                ],
                selected: {_kind},
                onSelectionChanged: (s) => setState(() => _kind = s.first),
              ),
              const SizedBox(height: AppSpacing.lg),
              if (!delay) ...[
                AppTextField(
                  label: 'What is it? (optional)',
                  controller: _label,
                  hint: _kind == WhatIfKind.spend ? 'New phone' : 'Side job',
                ),
                const SizedBox(height: AppSpacing.lg),
                AppTextField(
                  label: 'Amount',
                  prefixText: _currency.symbol,
                  controller: _amount,
                  keyboardType: const TextInputType.numberWithOptions(
                    decimal: true,
                  ),
                  validator: Validators.amount(decimals: _currency.decimals),
                ),
                const SizedBox(height: AppSpacing.lg),
                DateField(
                  label: _kind == WhatIfKind.spend ? 'When?' : 'Arrives on',
                  value: _date,
                  firstDate: today,
                  lastDate: today.add(const Duration(days: 29)),
                  onChanged: (d) => setState(() => _date = d),
                ),
              ] else if (income.isEmpty)
                Text(
                  'You have no expected income to delay. Add some under '
                  'More, Expected income.',
                  style: theme.textTheme.bodyMedium,
                )
              else ...[
                DropdownButtonFormField<String>(
                  initialValue: _incomeId,
                  isExpanded: true,
                  decoration: const InputDecoration(labelText: 'Which income?'),
                  items: [
                    for (final i in income)
                      DropdownMenuItem(
                        value: i.id,
                        child: Text(
                          '${i.title} · ${i.detail}',
                          overflow: TextOverflow.ellipsis,
                        ),
                      ),
                  ],
                  onChanged: (id) => setState(() => _incomeId = id),
                ),
                const SizedBox(height: AppSpacing.lg),
                Text('How late?', style: theme.textTheme.bodyMedium),
                const SizedBox(height: AppSpacing.sm),
                Wrap(
                  spacing: AppSpacing.sm,
                  children: [
                    for (final d in _delayOptions)
                      ChoiceChip(
                        label: Text('$d days'),
                        selected: _days == d,
                        onSelected: (_) => setState(() => _days = d),
                      ),
                  ],
                ),
              ],
              const SizedBox(height: AppSpacing.xl),
              FilledButton(
                onPressed: delay && income.isEmpty
                    ? null
                    : () => _add([
                        for (final i in income) (id: i.id, title: i.title),
                      ]),
                child: const Text('Add change'),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
