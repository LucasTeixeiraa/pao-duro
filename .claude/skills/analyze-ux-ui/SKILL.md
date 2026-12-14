---
name: analyze-ux-ui
description: >-
  Use this skill when the user asks to review, audit, or improve the app's
  UX/UI, user interface, user experience, visual design, or user journey.
  Also triggered by phrases like "how can I improve the UI", "review the
  screens", "optimize the user flow", or "suggest design improvements".
  Analyzes screens, navigation flow, and component patterns to produce
  actionable UX/UI recommendations for a React Native finance app.
---

# Analyze UX/UI

Performs a structured UX/UI audit of the finance app, producing actionable
improvement recommendations organized by impact and effort.

---

## Step-by-Step Instructions

### Phase 1: Discover the UI Surface (Low-Token)

Do NOT read every component file. Use targeted discovery:

```bash
# 1. List all screens (route files)
Get-ChildItem -Recurse -Path "src/app" -Filter "*.tsx" | Select-Object -ExpandProperty FullName

# 2. List all UI components
Get-ChildItem -Recurse -Path "src/components" -Filter "*.tsx" | Select-Object -ExpandProperty FullName

# 3. Identify the theme/design tokens
Get-ChildItem -Recurse -Path "src/theme" -Filter "*.ts" | Select-Object -ExpandProperty FullName
```

### Phase 2: Analyze Key Screens

Read only the **critical screens** — these are the highest-traffic flows in a
finance app:

| Priority | Screen | File | What to Evaluate |
|----------|--------|------|------------------|
| 🔴 P0 | Dashboard/Home | `src/app/(tabs)/index.tsx` or `dashboard.tsx` | Information hierarchy, key metrics visibility |
| 🔴 P0 | Add Transaction | Look for modal/form in components | Number of taps to add an expense, field order |
| 🟡 P1 | Transactions List | `src/app/(tabs)/transactions.tsx` | Filtering, search, pagination UX |
| 🟡 P1 | Cards Management | `src/app/(tabs)/cards.tsx` | Credit card overview, invoice flow |
| 🟢 P2 | Goals | `src/app/(tabs)/goals.tsx` | Progress visualization, motivation design |
| 🟢 P2 | Settings | `src/app/(tabs)/settings.tsx` | Discoverability, dangerous action guards |
| 🟢 P2 | Categories | `src/app/categories/index.tsx` | CRUD flow, icon/color selection UX |

For each screen, read the file and evaluate:

1. **Component structure** — Is it clean or a monolithic render?
2. **User journey** — How many taps/steps to complete the main action?
3. **Error states** — Are empty states, loading states, and errors handled?
4. **Accessibility** — Are there `accessibilityLabel` props? Sufficient contrast?

### Phase 3: Evaluate the Design System

Read the theme files (`src/theme/colors.ts`, `spacing.ts`, `typography.ts`) and
the shared UI components (`src/components/ui/`):

- **Consistency**: Are colors, spacing, and typography used via tokens or
  hardcoded?
- **Component reuse**: Are there patterns that should be abstracted into shared
  components?
- **Dark mode**: Is there dark mode support or preparation for it?

### Phase 4: Assess Navigation & Information Architecture

Read the layout files:
- `src/app/_layout.tsx` (root navigator)
- `src/app/(tabs)/_layout.tsx` (tab navigator)

Evaluate:
- **Tab bar**: Are there too many/few tabs? Are icons intuitive?
- **Deep linking**: Can screens be reached directly?
- **Modal usage**: Are modals used appropriately (quick actions) vs. full screens
  (complex flows)?

### Phase 5: Generate the Audit Report

Produce a structured report with this format:

```markdown
# UX/UI Audit Report — BudgetControl
> Generated on: {DATE}

## Executive Summary
{2-3 sentences: overall UX maturity, biggest wins available}

## Screen-by-Screen Analysis

### {Screen Name}
- **Current state**: {what it does well}
- **Issues found**:
  1. {issue + severity 🔴🟡🟢}
  2. ...
- **Recommendations**:
  1. {specific, implementable suggestion}
  2. ...

## Cross-Cutting Concerns

### Information Hierarchy
{Are the most important data points (balance, recent transactions) prominent?}

### Interaction Cost (Tap Count)
| Action | Current Taps | Ideal Taps | Suggestion |
|--------|-------------|------------|------------|
| Add expense | ... | 2-3 | ... |
| View monthly report | ... | 2 | ... |

### Empty & Error States
{Which screens handle them? Which don't?}

### Design System Health
{Token usage consistency, component reuse score}

### Accessibility
{Key a11y gaps}

## Prioritized Recommendations

| # | Recommendation | Impact | Effort | Screen(s) |
|---|---------------|--------|--------|-----------|
| 1 | ... | High | Low | ... |
| 2 | ... | High | Medium | ... |
| ... | ... | ... | ... | ... |
```

> [!TIP]
> Focus recommendations on **reducing friction in daily-use flows**: adding
> transactions, checking balances, and reviewing spending. These are the
> actions users perform dozens of times per month.

### Phase 6: Validate

- Ensure every recommendation references a specific file or component.
- Confirm suggestions are compatible with Expo + React Native (no web-only APIs).
- Verify that high-impact items are truly achievable without native module changes
  (unless a dev build is already in use).

---

## Finance App UX Best Practices Checklist

Use this as a mental checklist during the audit:

- [ ] Balance/net worth is visible within 1 second of opening the app
- [ ] Adding a transaction takes ≤ 3 taps + typing the amount
- [ ] Categories have recognizable icons and distinct colors
- [ ] Transactions list supports pull-to-refresh and infinite scroll
- [ ] Monthly summary is accessible from the main screen
- [ ] Destructive actions (delete account, clear data) require confirmation
- [ ] Numbers use locale-appropriate formatting (currency, decimals)
- [ ] Charts/graphs have clear labels and legends
- [ ] Tab bar icons have labels for accessibility
- [ ] Haptic feedback on important actions (confirm payment, delete)
