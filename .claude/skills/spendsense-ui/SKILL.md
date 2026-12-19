---
name: spendsense-ui
description: SpendSense Flutter UI/UX design system and rules. Use for ANY work on apps/mobile that touches what the user sees - theme (Task 0.3.2), screens, widgets, forms, charts, empty/loading/error states, the dashboard, forecasts, scenarios, affordability, resilience or AI coach UI.
---

# SpendSense UI/UX skill

SpendSense helps people in Ghana (GH₵, Mobile Money, irregular income) avoid running out of money. The UI's job is **calm clarity**: one glance tells the user where they stand, what's coming, and whether a number is a fact or a guess. Never shame, never alarm needlessly, never decorate.

## 1. Design principles (in priority order)

1. **Truth is visible.** Every figure's nature is obvious from its styling: recorded fact, expected, forecast, or hypothetical (see §4). This is the product's core promise.
2. **One primary action per screen.** One filled button or FAB. Everything else is secondary (outlined/text).
3. **Numbers first.** Amounts are the largest, most legible things on a screen. Labels are quieter than values.
4. **Calm, non-judgmental tone.** Shortfalls are "needs attention", not "danger". Red is reserved for an actual projected negative balance or error.
5. **Thumb-friendly.** Primary actions in the lower half; tap targets ≥ 48×48dp.
6. **Every async view has 4 states:** loading, empty, error, data. No exceptions.

## 2. Tokens - single source of truth

Files (from architecture.md §4.1): `lib/app/theme/app_colors.dart`, `app_typography.dart`, `app_spacing.dart`, `app_theme.dart`.

**Never** hard-code a colour, font size, padding or radius in a widget. Use `Theme.of(context)` / `context` extensions or the token classes.

### Colour (Material 3, `ColorScheme.fromSeed` + explicit overrides)
| Token | Light | Use |
|---|---|---|
| primary (seed) | `#0F766E` deep teal | brand, primary actions, confirmed balances accent |
| onPrimary | `#FFFFFF` | |
| secondary | `#4338CA` indigo | forecast / projection elements |
| tertiary | `#B45309` amber | estimates, expected income, "needs attention" |
| error | `#B91C1C` | real negative balances, errors only |
| surface | `#FAFAF9` | background |
| surfaceContainer | `#F1F5F4` | cards |
| onSurface | `#1C1917` | primary text |
| onSurfaceVariant | `#57534E` | labels, secondary text |
| outlineVariant | `#E7E5E4` | dividers, card borders |

Semantic extras (put in a `ThemeExtension<FinanceColors>`): `income` = `#15803D`, `expense` = onSurface (expenses are normal life, NOT red), `hypothetical` = `#7C3AED` violet, `success` = `#15803D`.

Contrast: all text ≥ 4.5:1 against its background; verify when adding a colour. Never convey meaning by colour alone - pair with an icon, label or sign.

Dark theme: define tokens so it can be added later (light theme only is required for MVP Task 0.3.2).

### Typography
Font: **Inter** (bundled in `assets/fonts/`; fall back to platform default if not yet added). Use `TextTheme` roles only:
- `displaySmall` (36/44, w600, tabular figures) - hero balance
- `headlineSmall` (24/32, w600) - screen titles
- `titleMedium` (16/24, w600) - card titles, list primary
- `bodyLarge` (16/24) / `bodyMedium` (14/20) - content
- `labelLarge` (14/20, w500) - buttons; `labelMedium` (12/16, w500) - captions, chips

All money text uses `FontFeature.tabularFigures()` so digits align in lists.

### Spacing & shape
- 4dp grid: `AppSpacing.xs=4, sm=8, md=12, lg=16, xl=24, xxl=32, xxxl=48`.
- Screen horizontal padding: 16 (lg). Between cards: 12 (md). Between sections: 24 (xl).
- Radius: `AppRadius.sm=8` (chips, inputs), `md=12` (cards, buttons), `lg=20` (bottom sheets, hero card), `full` (pills, avatars).
- Elevation: flat. Cards use `surfaceContainer` + 1px `outlineVariant` border, elevation 0. Only FABs/bottom sheets elevate.

## 3. Money display (critical)

- Amounts arrive from the API as **strings of integer minor units** → parse to Dart `int`. Never `double` for value; format by integer division (`minor ~/ 100`, `minor % 100`) using currency metadata for decimals.
- One shared formatter (`core/formatting/money_formatter.dart`): `GH₵1,250.00`. Use the currency symbol from metadata, thousands separators, always 2 decimals for GHS.
- Signs: income `+GH₵500.00` in `income` colour; expense `−GH₵120.00` (true minus `−`) in onSurface; transfers neutral with a ⇄ icon - never shown as income or expense.
- Negative balances: `−GH₵250.00` in `error` colour + warning icon.
- Large hero balance may compact (`GH₵12.4k`) only in charts/axes; never in a place the user reads as the exact figure.
- Amount input: numeric keypad, currency prefix inside the field, formats as you type, stored as minor units.

## 4. Fact vs estimate vs forecast vs hypothetical (the signature pattern)

| Kind | Visual treatment |
|---|---|
| Recorded / confirmed | Solid text, solid chart line, no badge |
| Expected / estimated | `tertiary` colour accent, "Estimated" or "Expected" chip, `~` prefix optional, dashed outline on cards |
| Forecast / projected | `secondary` colour, dashed chart line, "Projected" label, show "Calculated <time>" |
| Hypothetical (scenario) | `hypothetical` violet, "What if" chip, striped/dashed fill; NEVER mixed into real lists |
| Offline / pending sync | Small cloud-off icon + "Pending sync" label; provisional figures say "Provisional" |
| AI explanation | Lives in chat bubbles; any figure the AI mentions links to a "supporting figures" card rendered from API data, not from AI text |

Create these as reusable widgets once (`shared/widgets/`): `MoneyText`, `DataKindChip`, `SyncStatusBadge`.

## 5. Components & patterns

- **Buttons:** `FilledButton` (primary, full-width on forms, 52dp tall), `OutlinedButton` (secondary), `TextButton` (tertiary). Destructive actions use outlined + error colour and a confirm dialog.
- **Cards:** `AppCard` wrapper; 16 padding; title row (`titleMedium` + optional trailing action) then content.
- **Lists:** transactions grouped by day with sticky date headers ("Today", "Yesterday", "Mon 15 Dec"); leading category icon in a tinted circle; trailing `MoneyText`.
- **Forms:** labels above fields; validate on blur and on submit; errors under the field in plain language ("Enter an amount greater than zero"); disable submit only while submitting (show spinner in button), not as a validation mechanism. Keep forms short - progressive disclosure for optional fields ("More details").
- **Bottom sheets** for quick add (income/expense/transfer) with segmented control at top.
- **Navigation:** bottom `NavigationBar` with 4–5 destinations: Home, Transactions, Plan (forecast & time travel), Coach, More. Center quick-add FAB on Home/Transactions.
- **Charts** (forecast): line chart, today marker, safety-buffer horizontal line in `tertiary`, shortfall region shaded in `error` at 12% opacity, tooltips show date + exact `MoneyText`. Use `fl_chart`. Label axes; ≤ 5 y-ticks.
- **Feedback:** SnackBar for completed actions ("Expense recorded"), with Undo only where reversal is supported. Haptic `selectionClick` on successful save.

## 6. States

- **Loading:** skeleton placeholders matching final layout (shimmer optional, subtle). Spinner only inside buttons or for < 1 item.
- **Empty:** icon/illustration + one sentence + primary action ("No accounts yet. Add your cash, bank or Mobile Money account." [Add account]).
- **Error:** plain-language message + Retry. Never show raw exceptions, codes or stack traces. Map API `error.code` to friendly copy.
- **Insufficient data:** explicit state for forecasts/allowance/affordability: explain what's missing and link to add it. Never show a made-up number.

## 7. Copy & tone

- Short, warm, specific. Second person. Sentence case everywhere.
- Say "You may run short by GH₵250 around 24 Dec" - not "WARNING: NEGATIVE BALANCE".
- Affordability statuses: Comfortable / Possible with caution / Not recommended / Need more information.
- Resilience is never a score of the person: "Upcoming bills: Covered", "Emergency savings: 1.5 months".

## 8. Accessibility

- Support text scaling to 200%: no fixed heights on text containers; test with `MediaQuery(textScaler: TextScaler.linear(2))` in widget tests for key screens.
- `Semantics` labels on icon-only buttons and on `MoneyText` (read "minus 120 cedis" correctly).
- Respect reduced motion (`MediaQuery.disableAnimations`). Animations ≤ 250ms, `Curves.easeOutCubic`.

## 9. Code rules for UI

- Widgets contain no business logic or financial calculation - only formatting of server values (architecture §5.4).
- Extract any widget used twice into `shared/widgets/`; feature-only widgets stay in `features/<f>/presentation/widgets/`.
- `const` constructors wherever possible. Each screen file < ~250 lines; split into private widgets.
- Every new shared widget gets a widget test; every screen gets a test for loading, empty, error and data states once it's connected.

## 10. Checklist before finishing any UI task

- [ ] No hard-coded colours/sizes/radii - tokens only
- [ ] Money via `MoneyText`/formatter from `int` minor units
- [ ] Fact/estimate/forecast/hypothetical styled per §4
- [ ] Loading, empty, error (and insufficient-data where relevant) states
- [ ] Tap targets ≥ 48dp, semantics labels, works at 2× text
- [ ] One primary action; copy is calm and plain
- [ ] `flutter analyze` clean, widget tests pass
