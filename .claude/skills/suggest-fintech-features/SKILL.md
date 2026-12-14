---
name: suggest-fintech-features
description: >-
  Use this skill when the user asks for new feature ideas, innovation
  suggestions, or wants to know what to build next. Also triggered by phrases
  like "what features should I add", "suggest improvements", "fintech ideas",
  "what's missing in my app", "next features", or "roadmap suggestions".
  Analyzes the current feature set and proposes 3-5 high-impact, feasible
  features that align with the local-first Expo + SQLite stack.
---

# Suggest Fintech Features

Analyzes the current state of the app and proposes 3–5 innovative, high-impact
features that are **feasible to implement** with the existing stack
(Expo + SQLite, local-first, no backend required).

---

## Principles

1. **Local-First Constraint**: Every suggestion must work entirely on-device.
   No feature should require a backend, user accounts, or cloud sync (unless
   using device-local backup/restore patterns).
2. **Incremental Delivery**: Features should be implementable in 1–3 days of
   work, not multi-week rewrites.
3. **User Value First**: Prioritize features that save users time or money
   in their daily financial life.

---

## Step-by-Step Instructions

### Phase 1: Understand Current Capabilities (Read PROJECT-STATE.md)

Before suggesting anything, the agent MUST know what already exists:

```bash
# Option A: If PROJECT-STATE.md exists (preferred — saves tokens)
Get-Item "PROJECT-STATE.md" -ErrorAction SilentlyContinue

# Option B: If not, do a quick scan
Get-ChildItem -Recurse -Path "src/app" -Filter "*.tsx" | Select-Object -ExpandProperty Name
Get-ChildItem -Recurse -Path "src/components" -Filter "*.tsx" | Select-Object -ExpandProperty Name
Get-ChildItem -Recurse -Path "src/db/repositories" -Filter "*.ts" | Select-Object -ExpandProperty Name
```

If `PROJECT-STATE.md` exists, read it. If not, suggest running the
`map-project-memory` skill first.

From the discovery, build a **Current Feature Matrix**:

| Category | Feature | Status |
|----------|---------|--------|
| Transactions | Manual entry | ✅ Exists |
| Transactions | Categorization | ✅/❌ |
| Transactions | Recurring/fixed | ✅/❌ |
| Visualization | Pie chart by category | ✅/❌ |
| Visualization | Trend over time | ✅/❌ |
| Cards | Credit card tracking | ✅/❌ |
| Cards | Invoice management | ✅/❌ |
| Goals | Savings goals | ✅/❌ |
| Reports | Monthly PDF export | ✅/❌ |
| Data | Backup/restore | ✅/❌ |
| Data | CSV import/export | ✅/❌ |

### Phase 2: Identify Feature Gaps

Compare the Current Feature Matrix against this **Fintech Feature Universe**
(features commonly found in top personal finance apps):

#### Tier 1 — Core (Must-Have)
- [x] Manual transaction entry
- [ ] Automatic categorization (ML or rule-based)
- [ ] Budget limits per category
- [ ] Recurring transaction templates
- [ ] Multi-currency support
- [ ] Search and filter transactions

#### Tier 2 — Engagement (Retention Drivers)
- [ ] Gamified savings goals (streaks, milestones, badges)
- [ ] Spending insights ("You spent 30% more on food this month")
- [ ] Bill reminders / notification scheduling
- [ ] Monthly financial health score
- [ ] Year-in-review summary

#### Tier 3 — Power User
- [ ] CSV/OFX import from bank statements
- [ ] Custom categories with rules (auto-assign)
- [ ] Multiple accounts (checking, savings, cash)
- [ ] Tags/labels system for cross-category tracking
- [ ] Forecasting (predict next month based on history)

#### Tier 4 — Delight
- [ ] Widget for home screen (Expo Widgets API)
- [ ] Quick-add via share sheet / shortcut
- [ ] Photo receipt scanning (on-device OCR)
- [ ] Customizable dashboard layout
- [ ] Themed icons and color schemes

### Phase 3: Score and Select Features

For each gap identified, score it on two axes:

| Feature | User Impact (1-5) | Implementation Effort (1-5) | Stack Compatible | Score |
|---------|------------------|---------------------------|------------------|-------|
| ... | ... | ... | ✅/❌ | Impact × (6 - Effort) |

> [!IMPORTANT]
> Only suggest features that score ≥ 12 (high impact, reasonable effort) AND
> are fully compatible with local-first Expo + SQLite.

Select the **top 3–5 features** by score.

### Phase 4: Write Detailed Proposals

For each selected feature, produce:

```markdown
## Feature {N}: {Feature Name}

### 💡 Concept
{1-2 sentence description of what the user sees and why it matters}

### 📊 Impact
- **User value**: {how it saves time/money or improves financial awareness}
- **Engagement**: {how it drives daily app usage}
- **Differentiation**: {what makes it stand out from competitor apps}

### 🏗️ Implementation Outline
1. **Database changes**: {new tables/columns needed}
2. **New screens/components**: {list with approximate complexity}
3. **Business logic**: {key algorithms or rules}
4. **Estimated effort**: {S/M/L — hours or days}

### ⚙️ Technical Feasibility
- **Expo compatibility**: {which Expo modules are needed}
- **SQLite considerations**: {query patterns, new indexes}
- **Local-first**: ✅ {confirm no backend needed, or note offline-friendly pattern}

### 🚀 Quick Start
{3-5 concrete first steps to begin implementation}
```

### Phase 5: Create a Suggested Roadmap

Arrange the selected features in a recommended build order:

```markdown
## Suggested Implementation Roadmap

### Sprint 1 (This Week)
- {Feature with lowest effort + highest impact}

### Sprint 2 (Next Week)
- {Feature that builds on Sprint 1 or second-highest ROI}

### Sprint 3 (Following Week)
- {Remaining features}

### Rationale
{Why this order? Dependencies, compound value, etc.}
```

### Phase 6: Validate

Before presenting suggestions:

- [ ] Every feature works 100% offline (local-first constraint)
- [ ] No feature requires an Expo native module that isn't available in Expo Go
  or current dev build (check `app.json` for plugins)
- [ ] Database changes are backward-compatible (additive migrations only)
- [ ] No feature duplicates something that already exists in the app
- [ ] Implementation estimates are realistic for a solo/small-team developer

---

## Anti-Patterns to Avoid

Do NOT suggest:
- ❌ Cloud sync / backend services (violates local-first)
- ❌ Social features / sharing (out of scope)
- ❌ AI/ML features requiring large models on-device (impractical on mobile)
- ❌ Features requiring paid APIs (keep it free/open)
- ❌ Multi-platform features (web app, desktop) — stay focused on mobile

Simple on-device heuristics (rule-based categorization, trend detection) ARE
encouraged as lightweight "smart" features.
