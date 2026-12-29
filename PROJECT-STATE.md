# PROJECT-STATE.md
> Mantido pela skill `map-project-memory`. Última atualização: 2026-12-29 — **Android v3.1.0** (`app.json` 3.1.0, versionCode 6), PRs #36 a #39: widgets configuráveis e contas fixas com ignorar; e **web v1.0.0** (`src/constants/webVersion.ts`), PRs #40 a #43: o mesmo app no navegador, em <https://lucasteixeiraa.github.io/pao-duro/>. Banco na **v25**. O histórico das versões anteriores está nas seções “Ponto de parada” no fim do arquivo e no Git.

## Tech Stack
App de finanças pessoais e a dois, **local-first**: **Expo SDK 58**, React 19.3, React Native 0.88, **Expo Router**, `expo-sqlite`. Nome: **Pão Duro** (pacote npm `equilibra`, slug `budgetControl`, package Android inalterado).
- Persistência 100% local em SQLite (WAL, foreign keys), SQL assíncrono cru via repositórios tipados.
- Estado: `FinancialContext` (`useFinancial()`) agrega os domínios de `src/context/domains/` (transações, contas e caixinhas, cartões e faturas, categorias e despesas fixas, despesas divididas).
- Dinheiro: `src/utils/currencyMath.ts` (centavos inteiros, regra do resto); exibição por `<MoneyText>` (`src/components/ui/MoneyText.tsx`), que centraliza formatação BRL (`src/utils/formatters.ts`), `tabular-nums` e máscara do Modo Privacidade. O banco ainda guarda valores em reais (REAL).
- Tema escuro OLED em `src/theme/` (`colors`, `withAlpha`, `swatches`, `typography`, `spacing`/`layout`/`radius`). Telas e componentes não usam cor escrita à mão (exceção: o HTML do relatório PDF). A paleta extra de categorias e o azul do Google são tokens (`categorySwatchExtras`, `colors.googleBlue`).

## Regras de produto
- 4 abas + botão central: **Início, Extrato, + Lançar, Carteira, Planejar**.
- A seção **A Dois** e o seletor de rateio só existem com pareamento ativo (`isSharedAccountActive`).
- **Três modos** (`domain/household`): só eu; a dois dividindo; a dois com uma renda só (gasto da casa, sem divisão nem acerto).
- A conta vem preenchida por `domain/funding/resolveAccount`: escolhida à mão → forma de pagamento escolhida (`payment_methods.account_id`) → categoria (`categories.account_id`) → forma pré-selecionada → primeira ativa.
- Uma única folha **Transferir** (`TransferSheet`) para conta→conta, guardar e resgatar de caixinha.
- Compra no crédito não mexe no saldo; só o pagamento da fatura debita a conta.
- Rateio pré-preenchido pela proporção das rendas do mês e editável por lançamento.
- Toda exclusão/ação destrutiva passa por `ConfirmActionModal` com o efeito contábil descrito.
- Categorias **não são excluídas**: são inativadas (`categories.is_active = 0`). Inativas somem de Lançar, filtros e tetos, mas mantêm o histórico; aparecem só na tela de Categorias (seção "Inativas", com reativar). Nome de categoria é único sem diferenciar acento/maiúsculas (inclui inativas).
- Renomear uma subcategoria leva junto o histórico (lançamentos, despesas fixas, regras e a favorita).
- **Ajuste de saldo** é um tipo próprio (`classification = 'ajuste_saldo'`, valor com sinal, categoria técnica `cat-ajuste`): mexe só no saldo da conta e não entra em receitas, despesas, tetos ou gráficos.
- **Pagamento de fatura** gera um lançamento `pagamento_fatura` (id `tx-inv-<id do pagamento>`, categoria técnica `cat-fatura`, conta debitada em `account_id`, `credit_card_id` nulo) via `src/db/invoicePaymentLedger.ts`. Fica fora de receitas/despesas (`isMovementOnly`). Não se edita nem se repete; tocar/excluir no Extrato abre "Desfazer pagamento" (`deleteWithinTransaction` → `undoInvoicePaymentWithinTransaction`: devolve o valor à conta, apaga o pagamento e recalcula a fatura). Filtro "Faturas" no Extrato.
- **Recorrência das fixas** (`src/utils/recurrence.ts`): vencimentos pela frequência real — por mês (mensal, anual, `personalizada` a cada N meses = bimestral/trimestral/semestral/outra) a partir de `startDate`, ou por dia (semanal 7, quinzenal 15) a partir do `dueDay` do mês de início; duração `meses`/`data_fim` limita. Usado por próximas contas, calendário, previsão, "para gastar hoje", resumo do mês e lembretes. Seletor: `components/launch/RecurrencePicker.tsx` (Lançar e Gerenciar fixas).

## Project Structure
```
src/
├── app/                      # Rotas (Expo Router)
│   ├── _layout.tsx           # GestureHandlerRootView → DatabaseProvider → FinancialProvider → Stack
│   ├── (tabs)/_layout.tsx    # Barra de abas flutuante; toque longo no + abre QuickLaunchSheet
│   ├── (tabs)/dashboard.tsx  # Início
│   ├── (tabs)/transactions.tsx # Extrato
│   ├── (tabs)/index.tsx      # Lançar
│   ├── (tabs)/cards.tsx      # Carteira
│   ├── (tabs)/goals.tsx      # Planejar (+ A Dois)
│   ├── settings.tsx          # Ajustes (?open=fixed|payment|backup|house|pairing|widgets)
│   ├── welcome.tsx           # Primeiro uso guiado (app vazio)
│   ├── weekly-review.tsx     # Revisão da semana
│   ├── events/               # Viagens e eventos: lista e detalhe
│   ├── installment-simulator.tsx # Vale parcelar?
│   ├── month-close.tsx, notification-inbox.tsx, +not-found.tsx
│   ├── split-rules.tsx       # Regras de divisão do casal (v14)
│   ├── categories/           # Lista/edição e criação de categorias
│   └── calendar.tsx, import.tsx
├── components/
│   ├── ui/                   # Primitivos: Button, Card, CardDivider, Badge, Chip, IconButton, FieldRow,
│   │                         # MoneyText, SegmentedControl, ProgressBar, ModalSheet, ConfirmActionModal,
│   │                         # InfoHelpButton, ScreenHeader, SectionHeader, EmptyState, AppLogo, Skeleton,
│   │                         # FormFields (Field, TextField, MoneyField, ColorSwatches)
│   ├── home/                 # BalanceHeroCard, HomeTasksCard (o que pede ação), ForecastCard, SavingHighlightCard,
│   │                         # HomeHouseCard, UpcomingBillsCard, CoupleBalanceCard, HomeToolbar
│   ├── analysis/             # Análises: economizar, o que mudou, ritmo, tendência, hábitos
│   ├── events/               # EventCard, EventFormSheet, EventToggle (Lançar), seções do Início e do Planejar
│   ├── statement/            # StatementFilters, DayHeader
│   ├── launch/               # AmountInput, LaunchHeader, DescriptionField, TransferSection, FixedExpenseFields,
│   │                         # InstallmentsSelector, SplitSection, LaunchPickers
│   ├── wallet/               # AccountFormSheet, AdjustBalanceSheet, TransferSheet, VaultFormSheet, CardFormSheet,
│   │                         # PayInvoiceSheet, WalletCards (resumo, AccountCard, VaultCard), CreditCardPanel,
│   │                         # AccountChips, sheetStyles (+ errorMessage)
│   ├── plan/                 # BudgetList, BudgetLimitSheet, OpenInstallmentsCard
│   ├── couple/               # CoupleSection (Resumo/Acerto), HouseholdModeSheet, CouplePairingSheet, CoupleSyncCard,
│   │                         # HouseBudgetCard/Sheet, HouseExpenseToggle, PixSheet, SettlementCalculator, SplitRuleSheet
│   ├── settings/             # SettingsRow/Group, CoupleSettingsGroup, ReminderSettings, BackupModal, WidgetsSheet
│   ├── navigation/           # SideNav (≥1024), HeaderLogo
│   ├── web/                  # Só na web: BackupReminderCard, InstallGuide, WebAppSettings, WebWelcomeSteps, UpdateToast
│   ├── payment/, categories/, review/, welcome/, security/, monthClose/, calendar/, import/, fixed/
│   ├── notifications/        # NotificationCaptureBridge (liga a captura ao banco; não desenha nada),
│   │                         # CapturePermissionGuide, InboxItemRow/Sheet, UndoBanner, DiagnosticsSection
│   └── *.tsx                 # TopHudHeader, QuickLaunchSheet, TransactionItem, TransactionActionModals,
│                             # FixedExpensesModal, DateTimePickerModal (`dateOnly` para só o dia), QrCode…
├── hooks/                    # useLaunchForm, useStatementList, useTransactionActions, useUpcomingBills,
│                             # useSheet (folha com remontagem por chave), useTabBarClearance,
│                             # useNotificationCapture (drain do buffer nativo → fila, ao abrir/voltar ao app),
│                             # useNotificationInbox/usePendingInboxCount (tela da fila e aviso do Início)
├── context/                  # FinancialContext + domains/
├── db/                       # database.ts, schema.ts (baseline v8), migrations/index.ts, coupleLink.ts,
│                             # backupRestore.ts, repositories/
├── services/                 # googleDriveService, coupleSyncService, notifications, receipts, storage
├── domain/                   # Regras puras testadas: splitRules/, closures/ (acerto por lote, data de fechamento,
│                             # fechamento do mês, trava de edição, mescla do sync), notifications/ (ruído,
│                             # 5 intenções, parsers por emissor/carteira, vínculo, fusão, duplicado, sugestão),
│                             # matching/ (motor único de casamento), receipts/ (texto de comprovante),
│                             # reconciliation/ (extrato × app), cashflow/ (60 dias), commitments/ (fixas
│                             # detectadas, parcelas em aberto), savings/ (aporte programado, provisão anual),
│                             # voice/ (frase → lançamento), reminders/, security/ (bloqueio com digital),
│                             # funding/ (de qual conta sai), categories/ (escolha), analysis/, household/,
│                             # review/ (semana), events/, purchase/ (parcelar), pix/ (BR Code), widgets/
├── theme/, types/, data/ (initialUserBackup.json)
└── utils/                    # currencyMath, formatters, billing (ciclo e faturas), bankStatementParser
modules/
└── notification-capture/     # Expo Module local (Kotlin): NotificationListenerService, buffer JSONL em filesDir,
                              # allowlist; JS: isPermissionGranted, openPermissionSettings, setAllowedPackages, drain, onCaptured
├── receipt-import/           # intent de Compartilhar + OCR no aparelho (ML Kit; PDF via PdfRenderer)
├── voice-input/              # reconhecedor de voz do Android (pt-BR, preferência offline)
├── save-file/                # tela "Salvar em" do Android para o backup em arquivo
└── home-widgets/             # 10 widgets (AppWidgetProvider + RemoteViews) e a tela "Personalizar"; desenham o retrato que o app manda
public/                       # Página, manifesto e ícones da versão web; scripts/finish-web.mjs e scripts/web/sw.js terminam o build
plugins/                      # withAndroidShortcuts.js (4 atalhos do ícone), withReceiptShare.js (Compartilhar), withLatestIntent.js (toque com o app encerrado)
```

## Database
`budgetcontrol.db`. `src/db/schema.ts` é a fonte única (baseline **v8**; as migrações v1–v7 foram incorporadas). Migrações aplicadas depois: **v9** (`v9_inactive_categories_and_adjustments.ts`: `categories.is_active` e conversão dos ajustes antigos `tx-adj-*` para `ajuste_saldo`) **v10** (`v10_couple_goals.ts`: tabela `couple_goals`) e **v11** (`v11_invoice_payment_transactions.ts`: categoria `cat-fatura` e lançamento no Extrato para os pagamentos de fatura já feitos, sem mexer em saldo; a restauração de backup faz o mesmo) e **v12** (`v12_lote1_icons_and_indexes.ts`: ícone da transferência `swap-horiz`, acertos do casal antigos viram `transferencia_interna` de um lado só, apaga `gdrive_access_token`, remove os índices redundantes `idx_tx_date/month/category/credit_card`; a restauração repete as duas normalizações) e **v13** (`v13_settlement_titles.ts`: títulos/descrições de acertos antigos de "(AAAA-MM)" para "(Nov/2026)"; também roda após restaurar backup) e **v14** (`v14_couple_split_rules.ts`: tabela `couple_split_rules`, regra de divisão por categoria/subcategoria; vai no backup, não no sync E2EE) e **v15** (`v15_closures.ts`: tabela `closures` + `transactions.closure_id`, índices `idx_closures_kind_status`, `idx_transactions_shared_open`, `idx_transactions_closure`; acertos mensais `settled` viram lotes `legacy_month` com o mesmo id — `backfillLegacyClosures`, também roda após restaurar backup; o líquido e o sentido vêm do lançamento do acerto quando ele existe) e **v16** (`v16_legacy_settlement_net.ts`: `repairLegacySettlementNets` corrige o líquido dos lotes `legacy_month` confirmados neste aparelho, e a linha de `couple_settlements`, pelo valor/sentido do lançamento do acerto; idempotente, também roda após restaurar backup) e **v17** (`v17_couple_sync_v4.ts`: `transactions.updated_at` e tabela `sync_tombstones`, com os triggers de `createCoupleSyncTriggers` em `schema.ts`: toque do `updated_at` em todo UPDATE e tombstone ao excluir/deixar de compartilhar um gasto em comum; a restauração de backup e o reset limpam os tombstones) e **v18** (`v18_notification_inbox.ts`: tabela `notification_inbox`, fila da captura de notificações, só no aparelho: fora do backup e do sync, limpa ao restaurar/resetar; colunas anuláveis `accounts.institution`, `accounts.modality` e `credit_cards.institution`, que vão no backup) e **v19** (`v19_transaction_external_id.ts`: `transactions.external_id` + índice `idx_tx_external_id`; id da origem, como o FITID do OFX; vai no backup, fora do sync do casal) e **v20** (`v20_savings_auto_contribution.ts`: `savings_goals.auto_amount`, `auto_day`, `auto_account_id`, o aporte programado; vai no backup, fora do sync) e **v21** (`v21_savings_provision_fixed.ts`: `savings_goals.provision_fixed_id`, FK para `fixed_expenses` com `ON DELETE SET NULL`, a fixa anual que a caixinha provisiona; vai no backup, restaurado depois das fixas; fora do sync) e **v22** (`v22_inbox_payment_method.ts`: `notification_inbox.payment_method_id`, a forma de pagamento sugerida do aviso; só no aparelho). Banco novo é semeado por `initialUserBackup.json`; banco em v7 é atualizado no lugar; anterior é recriado. Migrações novas: versão > 8 em `src/db/migrations/index.ts` + refletir em `schema.ts` e `backupRestore.ts`.

**Boot e reparo de schema (`src/db/bootstrap.ts`, `bootstrapDatabase`; `database.ts` só abre e configura PRAGMAs):** em **todo** boot roda `createSchema` numa transação antes do seed e das migrações. É idempotente: `TABLES_SQL` (`CREATE TABLE IF NOT EXISTS`) → `ensureSchemaColumns` (lê as colunas de `TABLES_SQL` com `parseTableColumns`, compara com `PRAGMA table_info` e faz `ALTER TABLE ADD COLUMN` do que faltar, sem tocar em dados) → índices (inclui os 3 da v15) → triggers. Motivo: a versão gravada em `migrations` não garante as colunas. A v7 do APK v2.0 (`1f58d13`) não criava `payment_methods.account_id` nem `transactions.custom_my/partner_weight_pct`, e a v7 foi reeditada em `9126660` sem trocar o número. O índice `idx_payment_methods_account` quebrava o boot com `no such column: account_id`. `replaceDatabaseDataFromBackup` também chama `createSchema` antes de restaurar. Testes: `src/db/__tests__/schemaUpgrade.test.ts`, com fixtures do DDL real de cada versão histórica (`fixtures/legacySchemas.json`: v7 do APK v2.0, v7 da etapa-1, v8, v10–v15). Toda coluna nova precisa estar em `TABLES_SQL` para entrar no reparo.

21 tabelas mais a fila `notification_inbox`, os `sync_tombstones` e o controle `migrations`: `house_budgets`, `spending_events`, `couple_split_rules`, `closures`, `accounts`, `categories`, `category_subcategories`, `payment_methods`, `credit_cards`, `savings_goals`, `transactions`, `fixed_expenses`, `fixed_expense_skips`, `credit_card_invoices`, `invoice_payments`, `app_settings`, `category_rules`, `tags`, `transaction_tags`, `couple_settlements`, `couple_goals`.

Migrations da 3.0.0: **v22** (`notification_inbox.payment_method_id`, forma escolhida na fila), **v23** (`transactions.house_funding`, tabela `house_budgets`; vão no backup e no sync) e **v24** (tabela `spending_events`, `transactions.event_id`; vão no backup, não no sync). Todas só acrescentam. Da 3.1.0: **v25** (tabela `fixed_expense_skips`: vencimentos de conta fixa ignorados; no backup vão em `fixedExpenses[].skippedDates`, fora do sync; sem FK, quem limpa é o `FixedExpenseRepository`). A tabela `user_achievements` das versões antigas fica no banco de quem atualiza, sem uso.

Pontos de domínio:
- `categories.account_id` — conta padrão da categoria; `categories.is_active` — inativa sem perder histórico.
- Categorias técnicas `cat-transferencia` e `cat-ajuste` (`TECHNICAL_CATEGORY_IDS` em `schema.ts`) ficam fora de `CategoryRepository.getAll`. `useFinancial().categories` traz só as ativas; `allCategories` traz ativas + inativas.
- `AccountRepository.update` não regrava o saldo (só lançamentos, transferências e `adjustBalance` mudam saldo).
- Busca do Extrato (`buildSearchCondition`): sem acento/maiúsculas em título, descrição, categoria, subcategoria e forma de pagamento; valor ("1.234,56", "45") e data ("15/11", "15/11/2026"); `%`/`_` literais. `getPaginated` devolve também `incomeTotal`/`expenseTotal` do filtro inteiro.
- `FinancialContext`: os efeitos dependem só de funções estáveis dos domínios (nunca do objeto do domínio, que muda a cada render). Toda mutação chama `refreshAfterMutation` (saldos, faturas, casal, análises; e a lista de lançamentos quando não foi o próprio domínio de lançamentos).
- `accounts.balance` e `savings_goals.current_amount` são desnormalizados: toda escrita que afeta saldo roda em `withTransactionAsync` (não aninhável; dentro de uma transação aberta use `insertWithinTransaction` / `deleteWithinTransaction`).
- `TransactionRepository.normalizeForWrite`: rateio só com pareamento, pesos somando 100, transferência com origem/destino válidos, conta herdada da categoria.
- Excluir caixinha devolve o guardado à conta vinculada (ou principal); excluir conta só desfaz vínculos.
- `couple_settlements`: `my_override_income = NULL` significa renda automática (soma das receitas do mês).
- `closures` (v15, lotes de fechamento; domínio puro em `src/domain/closures/`, repositório `ClosureRepository`):
  - `couple_settlement`: acerto do casal por lote (`open_until` = tudo em aberto até a data; `custom_range`; `legacy_month` = acerto mensal antigo). Itens marcados em `transactions.settlement_id` (= id do lote). Confirmar roda numa transação e falha inteiro se algum item já entrou em outro acerto. Cria a transferência de um lado só (como `settleMonth`).
  - `month_close`: fechamento guiado do mês; marca `transactions.closure_id` (editar só avisa).
  - Desfazer: só o lote mais recente de cada tipo, e só no aparelho que confirmou (`canRevertClosure`).
  - Trava no `TransactionRepository`: item com `settlement_id` só muda descrição/categoria; valor, data, conta, divisão, tipo e exclusão exigem desfazer o acerto (`SETTLED_LOCK_MESSAGE`). O lançamento do acerto não é editável nem excluível pelo Extrato.
  - `settleMonth`/`reopenMonth` (fluxo antigo) mantêm o lote `legacy_month` espelhado; `settleMonth` grava na linha de `couple_settlements` os totais e o líquido de `getSharedSummary` (percentual de cada gasto), os mesmos do lançamento — antes a linha guardava o líquido só pelo peso da renda e o histórico divergia da transferência (teste `legacySettlementNet.test.ts`); na UI o "reabrir mês" foi substituído pelo histórico de acertos (desfazer o mais recente).
  - "Registrar meu lado" (`ClosureRepository.registerMySide`/`unregisterMySide`): no lote espelhado da outra pessoa, cria aqui a `transferencia_interna` do acerto e grava `transfer_transaction_id` (não duplica). Se a outra pessoa desfizer o lote, o sync apaga essa transferência e avisa (`ClosureMergeSummary.revertedWithTransfer`).
  - `app_settings.month_close_day`: dia 1–31 ou `last_business_day` (padrão), hook `useMonthCloseDay`.
  - `app_settings.month_close_AAAA-MM`: checklist da tela `month-close` (JSON `{ stepId: 'done' | 'skipped' }`, `parseMonthCloseChecklist`/`applyChecklistMark` em `domain/closures/monthClose.ts`); fica no aparelho.
  - Sync E2EE payload **v5** (3.0.0): acrescenta modo da casa, orçamento da casa, `houseFunding` e a chave Pix; `householdTwoDevices.test.ts`. Lê a v4 e a v3.
  - Sync E2EE payload **v4** (`coupleSyncService.ts`, testes em `db/__tests__/coupleSyncTwoDevices.test.ts`): upsert por `updatedAt` (último a editar vence), pesos customizados, exclusões em `deletedSharedTransactions` (campo separado, APK v3 ignora; TTL 365 dias), item travado por lote vira `conflicts` no resultado. Erros de upload/download/decifrar sobem para a UI e deixam `pending_couple_sync = '1'`; só "arquivo da outra pessoa ainda não existe" conta como sucesso.
  - Sync E2EE payload **v3**: `closures` (só os confirmados aqui). O lote da outra pessoa entra como espelho (origem `partner`, sem lançamento local); conflito de itens → o primeiro confirmado vence e a divergência fica em `app_settings.couple_closure_divergences` (só deste aparelho, fora do backup).
- `couple_goals`: cada aparelho grava só `my_contributed`; `partner_contributed` vem do sync. Exclusão é lógica (`is_deleted`) para propagar ao outro aparelho.

## Faturas (`src/utils/billing.ts`)
`getCardBillingCycle`, `isCreditMethodName` (débito não é crédito) e `getCardInvoiceState` → por cartão: fatura **fechada** (ciclo anterior, se ainda houver saldo), fatura **aberta** (ciclo atual), parcelas futuras, limite usado/disponível. Id da fatura: `inv-<cardId>-<periodEnd>`; pagamentos casam só por `invoiceId`. Usado por Carteira (`CreditCardPanel`, `PayInvoiceSheet`) e Início (`useUpcomingBills`).

## Telas
| Rota | Tela | Conteúdo |
|------|------|----------|
| `(tabs)/dashboard.tsx` | Início | Saldo e resultado do mês, "Para gastar hoje", card "Fechar <mês>" (`MonthCloseCard`: da data de fechamento até o dia 7 do mês seguinte, enquanto aberto), próximas contas (fixas + faturas), saldo a dois (se pareado, abre o Cálculo do ajuste), gastos por categoria, últimos lançamentos. |
| `(tabs)/transactions.tsx` | Extrato | Lista paginada por dia (FlashList), busca (texto, valor, data), filtros por tipo (inclui Ajustes), conta e categoria, entradas − saídas do filtro inteiro, gestos de editar/excluir/repetir. Editar mantém a posição da lista. |
| `(tabs)/index.tsx` | Lançar | Despesa, receita ou transferência; valor, categoria → conta, forma de pagamento, parcelas, despesa fixa, rateio (se pareado), comprovante. |
| `(tabs)/cards.tsx` | Carteira | Resumo; Contas (ajustar, transferir, editar, excluir), Caixinhas (guardar, resgatar), Cartões (limite, fatura fechada/aberta, pagar/antecipar). |
| `(tabs)/goals.tsx` | Planejar | Tetos do mês, metas (caixinhas com alvo), ferramentas; aba **A Dois** só com pareamento, com abas internas **Resumo** (`CoupleSummaryTab`: rateio e rendas, sincronizar, despesas divididas) e **Cálculo do ajuste** (`SettlementCalculator` + `useSettlementPreview`: lote em aberto até uma data ou período, conta detalhada, itens por mês, conta do acerto com ciência de saldo insuficiente, histórico com desfazer/registrar meu lado e divergências). Params `tab`, `view`, `at` abrem direto a aba. Sem pareamento: convite para parear. |
| `month-close.tsx` | Fechar o mês | 3 etapas (Escopo → Prévia + checklist acionável de 6 itens → Confirmação e resumo), `useMonthClose`, componentes em `components/monthClose/`. Mês já fechado mostra o resumo e "Desfazer fechamento". Param `month=YYYY-MM`. |
| `settings.tsx` | Ajustes | Perfil, organização (categorias, fixas, formas de pagamento), ferramentas, fechamento do mês (`MonthCloseSettings`: dia padrão e "Fechar um mês"), lembretes, exibição, backup e conta compartilhada, restaurar dados iniciais. |
| `categories/*` | Categorias | Nome, ícone, cor, teto, conta padrão e subcategorias (renomear no lugar). Ativas com setas de ordem (trocam com a vizinha visível) e seção "Inativas". Lógica em `hooks/useCategoryManager.ts`. |
| `welcome.tsx` | Primeiro uso | Cinco passos que dá para pular: quem usa, contas e saldos, de onde sai cada forma, avisos. Só num app vazio (`needsFirstRun`). |
| `weekly-review.tsx` | Revisão da semana | Última semana de segunda a domingo: total contra a média, dias sem lançamento, gastos fora do normal. Sugerida no Início de domingo a quarta. |
| `events/index.tsx`, `events/[id].tsx` | Viagens e eventos | Orçamento por período, por dia e por categoria; junta os gastos já lançados nas datas. |
| `installment-simulator.tsx` | Vale parcelar? | Juros embutidos e quanto da renda já está comprometido mês a mês. Não lança nada. |
| `calendar.tsx`, `import.tsx` | Apoio | Calendário de contas, importação OFX/CSV (atômica, opcionalmente como fatura de cartão) com conciliação contra a conta da forma de pagamento (`ReconcileCard`: já no app, faltam, só no app, saldo LEDGERBAL). A leitura de cupom simulada saiu no PR #6 (item 30 do BACKLOG). |

## Services
| Serviço | Papel |
|---------|-------|
| `GoogleDriveService` | Backup na pasta visível "Pão Duro Backups" (escopo `drive.file`), com data e tamanho do último backup. Token vem de `services/googleAuth.ts` (`@react-native-google-signin/google-signin`, login nativo, sessão no Play Services; nada no banco). Exige cliente OAuth Android (pacote + SHA-1 da chave EAS) no Google Cloud. |
| Backup (`backupRestore.ts`) | Nunca exporta nem restaura `DEVICE_ONLY_SETTING_KEYS` (chave do casal, pareamento, tokens do Drive). Exporta `payment_methods.account_id`. |
| UI (Lote 2) | `ModalSheet`: Voltar/ESC fecha o teclado antes da folha e a folha sobe com o teclado (KAV `padding`). Chips de conta/atalhos/ícones/períodos quebram linha (sem `ScrollView horizontal`). `usePartnerName()` para o nome do parceiro. `formatMonthShortBR` ("Nov/2026"), `getDaysLeftInMonth` (conta hoje). Notificações não mostram valores. Legenda do gráfico: até 7 + "Outras", 1 casa, soma 100%. |
| Acerto do casal | `settleMonth` grava `transferencia_interna` (`cat-transferencia`) com um lado só (`accountId` ao pagar, `destinationAccountId` ao receber; opção `coupleSettlement`), não editável (reabrir o mês desfaz). |
| `CoupleSyncService` | Pareamento por QR Code e sincronização AES-256-GCM (um arquivo cifrado por pessoa). `db/coupleLink.ts` responde se há pareamento e o nome da outra pessoa. |
| `notifications` | Lembretes de fatura, contas fixas e lembrete diário. `syncScheduledReminders` reconcilia o agendado com o plano de `src/domain/reminders/` (id estável, sem duplicar). |
| `receipts` | Fotos de comprovante em disco local. |

## Versão web (v1.0.0)
Detalhes de arquitetura no AGENTS.md, seção “Versão web”. Em resumo:
- pares `.web.ts(x)`: `fileTransfer`, `printReport`, `shareText`, `googleAuth`, `notifications`, `receipts`, `webApp`, `openDatabase`, `tabLock`, `AlertHost`, `AppLockGate`, `ReceiptAttachmentBox`, `InviteScanner`, `useReminderResponses`;
- não existem lá: Drive, avisos do banco, voz, câmera, foto de comprovante, digital, lembretes e widgets;
- aviso de backup: `app_settings.file_backup_mark` (resumo do conteúdo e dia do último arquivo), `backup_reminder_frequency` e `backup_reminder_snoozed_day`, só do aparelho;
- publicação por tag `web-v*` (`.github/workflows/deploy-web.yml`).
- **Falta validar num iPhone de verdade** (Safari, instalação, Compartilhar e “Salvar em Arquivos”).

## Pendências conhecidas
- `credit_cards.payment_category_id` não é mais editável nem usado pela interface.
- Sem conferência em dois celulares de verdade: sync do casal pelo Drive e troca de arquivo entre dois apps. No emulador, só um arquivo cifrado gerado fora do app foi importado.
- `DateTimePickerModal` é o maior componente (1.600 linhas) e ainda não usa os primitivos de `ui/`.

## Diagnóstico visual (2026-11-18, emulador via ADB)

Sem crashes nem erros JS/SQLite no logcat. Achados principais: Lançar mostra estados vazios enquanto o banco carrega; teclado cobre a Descrição e o botão Salvar; Início tem seletor de período duplicado/truncado e chips sob os ícones; saldos das contas em R$ 0,00 (seed sem conta vinculada, sem saldo inicial); legenda 50/30/20 parece somar 150%; Extrato com 3 linhas de filtros e data repetida; lixeira sempre visível na Carteira; teto sem cor de alerta antes de 100%; categorias "Saúde" e "Saúde & Bem-Estar" duplicadas. "A Dois" não auditado (casal não pareado).

## Roteiro aprovado (itens do diagnóstico)

- **Lote 1 (urgente) — ✅ commit 9ab3406 (falta validar no aparelho):** 1 skeleton de carregamento no Lançar · 2 formulário rola até o campo ativo e Salvar visível com teclado · 3 autoabrir teclado numérico no Lançar como opção em Ajustes (padrão ativado) · 4 seletor de período único no Início, sem sobreposição · 5 pedir saldo inicial das contas (1º uso / todas em zero).
- **Lote 2 (UX/UI e produtividade) — ✅ commit 6165a29 (falta validar no aparelho):** 6 aviso de conta negativa no Lançar · 7 texto do 50/30/20 · 8 filtros do Extrato num botão "Filtros (n)" · 9 só hora no item + contraste da etiqueta de pagamento · 10 lixeira no modo edição e cards compactos na Carteira · 11 teto amarelo 80–100%, vermelho > 100% · 12 sugerir/mesclar categorias parecidas · 13 legenda do gráfico sem truncar · 14 "Repetir último"/favoritos no Lançar · 15 atalho do ícone "Nova despesa" · 16 swipe no item do Extrato (editar/duplicar/excluir).
- **Lote 3 (novas ferramentas) — ✅ implementado em 2026-11-18 (falta validar no aparelho):** 19 previsão de fim de mês e alerta de teto · 20 metas do casal com aporte proporcional à renda · 21 PDF mensal automático no Drive.
- **Status:** 19 dos 21 itens concluídos no código (1–16, 19–21). Os três lotes vão num único APK de teste.
- **Backlog futuro:** 17 e 18 (aprovados) e candidatos 22–27 da ideação de 2026-11-19 — ver `BACKLOG.md`.

## Status final da refatoração (2026-11-19) — ✅ pronta para merge (PR #1)

- **Baterias de teste no emulador:** A (fluxos, casal, faturas) e B (A Dois, categorias, tetos, auditoria de código), com conferência visual dos lotes de correção.
- **Commits de fechamento:**
  - `439aca3`: Lotes 1+2 (contabilidade do acerto, backup sem credenciais, login Google nativo, privacidade, datas, teclado, UI sem rolagem lateral).
  - `0e067bd`: ajustes finos (teclado do Lançar animado, seletor de data ressincroniza ao abrir, aporte sem valor com privacidade, autofoco nas folhas, títulos de acertos antigos via migration **v13**, sinal/cor do total do dia).
- **Banco:** versão atual **v16** (v14 regras de divisão, v15 `closures`, v16 reparo do líquido dos acertos antigos; branch `feat/casal-regras-fechamento`).
- **Pendência externa:** cliente OAuth Android (pacote + SHA-1 da chave EAS) no Google Cloud para o login do Drive.
- **Ponto de parada (2026-11-25):** ver "Retomar daqui" no fim do arquivo (PRs #2 e #3 mesclados na `main`; próximo é o PR #4).
- **Fora do escopo do merge:** itens do `BACKLOG.md` e as "Pendências conhecidas" acima (componentes antigos sem uso, modais grandes ainda sem os primitivos de `ui/`).

### Como o Lote 1 ficou no código
- `isLoading` do contexto só vira `false` depois da 1ª carga das análises (`analyticsReady`), para não piscar R$ 0,00. Lançar usa `Skeleton` (`components/ui/Skeleton.tsx`) no resumo do cabeçalho e `LaunchFieldsSkeleton` (`components/launch/LaunchSkeleton.tsx`) no lugar das linhas de categoria/pagamento/conta.
- `hooks/useKeyboardAwareForm.ts`: mede quanto o teclado cobre o contêiner (`keyboardDidShow` + `measureInWindow`, funciona com edge-to-edge) e aplica como `paddingBottom` (rodapé Salvar fica acima do teclado); rola o ScrollView até o campo focado (`TextInput.State.currentlyFocusedInput`). `scrollToTop()` (usado no `onFocus` do valor do Lançar) rola ao topo e mantém o topo depois que o teclado abre, para cabeçalho e atalhos continuarem visíveis. Substituiu o `KeyboardAvoidingView` do Lançar. Use-o em outros formulários longos.
- `SETTING_KEYS` em `AppSettingsRepository`: `auto_open_amount_keyboard` (padrão `true`; Ajustes › Exibição › "Abrir teclado ao lançar", via `hooks/useBooleanSetting.ts`) e `opening_balance_prompt_done`.
- Início: `TopHudHeader` ganhou `showMonthPill` e `actions`; o Início esconde a pílula de mês e põe calendário/importar/PDF/ajuda (`HomeQuickActions`) no cabeçalho, no lugar do selo da nuvem. `HomeToolbar` é só o filtro de período em largura total.
- Saldo inicial: no primeiro uso (`welcome.tsx`) ou pela tarefa do Início (`HomeTasksCard` → `OpeningBalanceSheet`), quando todas as contas estão zeradas. Cada saldo vira `ajuste_saldo` “Saldo inicial”. (Até a 2.2.0 abria sozinho, por `useOpeningBalancePrompt`.)

### Como o Lote 2 ficou no código
- **6** `useLaunchForm().overdraft` (conta de origem ficaria negativa; ignora receita, crédito e resgate de caixinha) → `components/launch/OverdraftWarning.tsx`, aviso que não bloqueia.
- **7** `DailySafeBudgetCard`: "Essenciais X% · Desejos Y% dos gastos · Poupou Z% da renda"; a mini barra agora divide a renda (gasto essencial/desejos + poupado).
- **8** `StatementFilters`: busca + botão "Filtros (n)" na mesma linha; tipos quebram linha (nada cortado); conta, categoria e "Só divididas" (só com casal pareado, `onlyShared` já existia no repositório) numa `ModalSheet`.
- **9** `TransactionItem` prop `timeOnly` (Extrato mostra só HH:mm); etiqueta da forma de pagamento maior (11px, ícone 12).
- **10** `AccountCard` compacto (padding sm, toque abre a edição, sem lixeira); "Excluir conta" mora no `AccountFormSheet` (`onRequestDelete`) e segue para o `ConfirmActionModal` com a contagem de vínculos.
- **11** `plan/BudgetList`: verde < 80%, amarelo 80–99,9%, vermelho ≥ 100%.
- **12** `CategoryRepository.merge(source, target)` numa transação: subcategorias unidas (grafia do destino vence, histórico ajustado), lançamentos/fixas/regras/cartões migram com nome/ícone/cor do destino, teto herdado se o destino não tiver, origem inativa. Receita só com receita; despesa fixa ↔ variável pode (o lançamento guarda o próprio tipo). UI: `CategoryMergeSheet` (sugere pares parecidos pelo nome) via botão no `CategoriesHeader`.
- **13** `CategoryPieChart`: nome da legenda em até 2 linhas.
- **14** `components/launch/LaunchShortcuts.tsx` + `TransactionRepository.getLaunchTemplates`: chip "Repetir último" e até 4 favoritos (combinações repetidas ≥ 2× em 90 dias, sem parcelas/rateios); um toque preenche tipo, título, categoria, subcategoria, forma de pagamento e valor.
- **15** `plugins/withAndroidShortcuts.js` (config plugin local, sem módulo nativo): atalhos estáticos do Android "Nova despesa", "Nova receita", "Transferir" → deep link `budgetcontrol:///?initialClassification=…&focus=1`; `focus=1` abre o teclado do valor mesmo com a opção desligada. 4º atalho "Lançar por voz" → `budgetcontrol:///?voice=1`, tratado em `LaunchShortcuts` (inicia o ditado uma vez e limpa o parâmetro). `expo-quick-actions` foi descartado (6.0.2 compilado para SDK 56).
- **16** já existia: `TransactionItem` usa `ReanimatedSwipeable` (direita = repetir hoje, esquerda = editar/excluir) e a exclusão passa pelo `ConfirmActionModal` de `TransactionActionModals`.

### Como o Lote 3 ficou no código
- **19** `utils/forecast.ts` (`computeMonthForecast`, em centavos) + `hooks/useMonthForecast.ts` (sempre o mês corrente). Competência: receitas − (gasto até hoje + ritmo diário dos variáveis × dias restantes + fixas ativas ainda não lançadas). Caixa: saldo das contas (fora investimento) − variáveis pagos em conta no ritmo atual − fixas pendentes − faturas (fechada/aberta) que vencem até o fim do mês. Riscos: `negative_result` (só com receita no mês), `budget_overrun` (soma dos tetos), `negative_cash` (só se há saldo). UI: `components/home/ForecastCard.tsx` (era `MonthForecastCard`) no Resumo do Início (toque mostra o cálculo). Aviso: `services/forecastAlert.ts` + `hooks/useForecastAlert.ts` (montado em `(tabs)/_layout.tsx`) agenda notificação `month_forecast` às 9h no canal `alerts`, só com permissão já concedida (`hasNotificationPermission`, não pede); repete o mesmo risco no máximo a cada 3 dias (`SETTING_KEYS.forecastAlertState`); sem risco, cancela.
- **20** `CoupleGoalRepository` + `hooks/useCoupleGoals.ts` + `utils/coupleGoals.ts` (`planCoupleGoal`: divide o alvo pela proporção das rendas do mês, ignorando o rateio manual; resto de centavos vai para o outro; com prazo mostra quanto por mês). UI: `couple/CoupleGoalsSection.tsx` e `couple/CoupleGoalSheets.tsx` dentro do A Dois (entre o rateio e a sincronização); excluir passa pelo `ConfirmActionModal`. Aporte/retirada só registra valor, não mexe em saldo de conta. Sync: payload v2 leva `coupleGoals` (`senderContributed` = meu aporte); na mescla o aporte do outro sempre atualiza, nome/alvo/prazo/exclusão seguem o `updatedAt` mais recente. Mudanças marcam `pending_couple_sync`. Backup exporta/restaura as metas (backups antigos sem o campo continuam válidos).
- **21** `services/monthlyReport.ts` (`runMonthlyReportIfDue`) + `hooks/useMonthlyAutoReport.ts` (uma vez por abertura, após a carga). Se `SETTING_KEYS.monthlyReportExportedMonth` < mês anterior e há token do Drive: gera o PDF com `generateMonthlyReportHTML` + `Print.printToFileAsync({ base64: true })`, envia `pao-duro-relatorio-AAAA-MM.pdf` com `GoogleDriveService.uploadBinaryFile` (multipart com parte Base64; reenviar substitui) e o backup JSON (`uploadBackup`). Falha não marca o mês (tenta na próxima abertura, ex.: token expirado); mês sem lançamentos é marcado sem enviar.
- QA no harness node:sqlite (`qa5.js`, 16/16): migration v10 sobre banco v9, números da previsão batem com o Início (gasto 3.874,18), riscos de caixa/teto, proporção 60/40 e centavos, mescla do sync (edição mais nova vence, aporte do outro entra, exclusão propaga), backup novo e antigo.


## Correções pós-validação (2026-11-23)
- **Boot**: `components/DatabaseGate.tsx` (em `_layout.tsx`, entre `DatabaseProvider` e `FinancialProvider`) só monta o app com o banco pronto; mostra "Preparando seus dados" ou erro com "Tentar novamente" (`retry` no `DatabaseContext`). Antes as telas abriam com `db` nulo e salvar dava "Database não inicializado".
- **Seed de instalação nova** (`src/data/initialUserBackup.json`, também usado pelo "restaurar padrões"): 18 categorias genéricas com subcategorias, 5 formas de pagamento (PIX, Débito, Crédito, Vale/Voucher, Dinheiro), sem lançamentos; as contas vêm do `seedEssentials` (só quando a tabela de contas está vazia: um backup que já traz contas não ganha as padrão). O histórico pessoal volta por Importar backup.
- **Categorias**: `components/categories/` — `CategoryIconPicker` (ícones de `getCategoryIcons(classification)`: receita × despesa, fixa com contas primeiro), `SubcategoryEditor` + `DraggableSubcategoryList` (segurar 250 ms e arrastar; a 1ª é a padrão; ações de acessibilidade mover para cima/baixo). Usados em `categories/new.tsx` e `CategoryEditModal` (este com `GestureHandlerRootView` dentro do `Modal`). Os dois usam `useKeyboardAwareForm`.
- **Saldo × faturas**: `SETTING_KEYS.discountInvoicesFromBalance` (Ajustes › Exibição, padrão desligado). Ligado, o `BalanceHeroCard` mostra "Saldo livre" = contas − `getOutstandingInvoicesTotal` (fechada + aberta dos cartões ativos, `utils/billing.ts`). `useBooleanSetting` agora sincroniza instâncias montadas da mesma chave.

## Fluxo de trabalho com agentes (2026-11-24)

- **Sessão principal em Opus (esforço alto)**: arquitetura, migrations, regras contábeis, E2EE e revisão final antes de commit.
- **Subagente `executor` (Haiku)** — `.claude/agents/executor.md`: buscas no código, `logcat`, `git status`/`diff`, `tsc`/`eslint` no WSL. **`orquestrador` (Opus)** — `.claude/agents/orquestrador.md`.
- **Auto-compactação** em 45% (`.claude/settings.json`).
- **TDD enxuto** (Red → Green → Refactor) obrigatório em cálculos contábeis, patrimônio, faturas, rateio do casal e migrations; testes com `jest-expo` (puros em `src/domain`/`src/utils` e de banco no simulador `node:sqlite`). UI/copy segue fluxo direto.
- **Skills de UX**: `ux-ui-ergonomics-audit` (20 princípios de UX/Motion + micro-interações estilo Emil Kowalski) e `impeccable` (`.claude/skills/impeccable/`, estado em `.impeccable/`) para `audit`/`polish`/`layout` cirúrgico tela a tela.
- **Ferramentas (2026-12-14, branch `chore/skills-e-ci`)**:
  - saíram 12 skills: 8 especificações já aplicadas e 4 duplicadas;
  - CI no GitHub (`.github/workflows/ci.yml`: `tsc`, `expo lint` e `jest` no Node 22);
  - E2E com o Maestro 2.14 (`.maestro/`, skill `maestro-e2e`, servidor MCP no `.mcp.json`), com 3 fluxos: `smoke`, `lancar-despesa` e `privacidade`;
  - plugin oficial do Expo instalado no escopo do usuário;
  - textos novos de UI passam pelo `design:ux-copy`;
  - advisor do Claude Code: não usar (decisão do usuário).

## Validação do APK 32917b39 no emulador (2026-11-24) — ✅ aprovado para merge

Conferido no `emulator-5554` (commit `0e067bd`):
- Lançar: teclado fecha suave com o formulário rolado até o fim; rodapé acompanha sem salto.
- Seletor de data abre na data/hora atual do formulário (não na da montagem); "Agora" atualiza o minuto.
- `CoupleGoalSheets` (aporte) no Modo Privacidade: valor vazio, sugestão mascarada, teclado numérico abre sozinho.
- Acerto antigo exibe "Acerto do casal (Nov/2026)" (v13).
- Calendário: "Total do Dia" com `−R$` vermelho / `+R$` verde.
- Fatura: pagar R$ 500,50 debitou a conta e zerou a fatura (patrimônio inalterado, fora de entradas/saídas); swipe "Desfazer" devolveu o saldo e reabriu a fatura.
- `logcat` (ReactNativeJS:E / AndroidRuntime:E): 0 erros, 0 crashes.

Achados corrigidos no código depois do teste: rótulo de acessibilidade do olho invertido no `TopHudHeader`; "hoje" do calendário preso no dia do cálculo quando o app fica aberto de um dia para o outro (`cashFlowDays` em `FinancialContext`).

## Casal: regras e fechamento — Bloco A (2026-11-24, branch `feat/casal-regras-fechamento`)

- Passo 0: Jest (`e93b17d`). Item 22 — regras de divisão por categoria (v14, tela `split-rules`): `aded2a9`.
- Núcleo do fechamento (v15 + TDD): tabela `closures`, trava de edição, backup e sync v3 (ver Database). Sem telas ainda.

## Casal: regras e fechamento — Bloco B (2026-11-24, mesma branch, PR #2)

- B1 `dd55ef9`: registrar meu lado (repositório + TDD), `describeTransactionLock` (`domain/closures/lockInfo.ts`: texto da trava com lote/período e o caminho `A Dois › Cálculo do ajuste`), resumo da mescla do sync.
- B2 `c62cd02`: abas Resumo / Cálculo do ajuste em A Dois; `SharedSettlementModal` removido.
- B3 `2664939`: `month_close_day` em Ajustes, card no Início, tela `month-close`.
- B4 `4a5b371`: trava na edição (`components/statement/TransactionLock.tsx`: faixa, `LockedFields` apaga e desativa valor/tipo/pagamento/divisão/conta/data; descrição, categoria e tags livres) e no Extrato (tocar no lançamento do acerto ou excluir item travado abre aviso com atalho para o Cálculo do ajuste, em `TransactionActionModals`).
- Pendente conhecido: `settings.tsx` com 412 linhas (já passava de 400 antes do bloco).

## Correções da conferência visual (2026-11-24, PR #2)

Conferência do APK `ac1a66be` no `emulator-5554` gerou 17 achados + Regras de divisão; corrigidos em 2 commits:
- **Commit 1 (`9097584`, comportamento/contabilidade/privacidade):**
  - #1 `EditTransactionModal` fica sempre montado (desmontar o `Modal` visível deixava o Android preso); `useTransactionActions.afterKeyboard` fecha o teclado da busca antes de abrir edição/exclusão (o último toque vale).
  - #14 líquido dos acertos mensais antigos (ver Database, v16).
  - #10 valor da edição mascarado com o Modo Privacidade (aparece só enquanto digita).
- **Commit 2 (polimento/a11y):**
  - Fechamento do mês: rodapé com "Voltar" de largura mínima (#2), "Feito"/"Pular" agrupados (#3), "vence/vencem" (#4), checklist salvo em `month_close_AAAA-MM` com selos "Feito"/"Pulado" sem trocar o texto (#5), textos de N/A mais claros (#6), "Fechamento desfeito" como aviso no tema escuro em vez de `Alert` (#7), "Fechar novembro" minúsculo em todo lugar (#17). `Button` reduz a fonte até 85% antes de cortar.
  - Edição: divisão vira switch "Dividir esta despesa" igual ao Lançar (#8); bloco travado mais apagado (0.35) e selo afastado da faixa (#9); aviso de exclusão travada com texto próprio (`TransactionLockInfo.deleteMessage`, #11).
  - "Marcar como acertado" indisponível vira botão secundário (#12). Linha do Extrato com fundo opaco atrás (`childrenContainerStyle`) para as ações de swipe não vazarem (#13).
  - Acessibilidade: rótulos explícitos nos seletores da edição e nas linhas do `OptionPickerModal` (o leitor lia o glifo do ícone, #15); X da edição, setas do calendário e "Limpar busca" com rótulo (#16).
- **Teclado aberto (reconferência no aparelho):**
  - `d19a3a3`: o sistema de toque segue a árvore React, então uma folha (`Modal`) renderizada dentro do ScrollView do `ScreenContainer` herdava o padrão `keyboardShouldPersistTaps="never"` e o 1º toque só fechava o teclado ("Salvar regra" pedia 2 toques). `ScreenContainer` passou a usar `"handled"`.
  - `847f461`: mesmo ajuste em todos os ScrollViews (inclusive os horizontais) de `EditTransactionModal`, `TransferSheet`, `FixedExpensesModal` e `PaymentMethodsModal`. Regra: todo ScrollView ancestral de um botão de folha precisa de `"handled"`.
  - `c324336`: `EditTransactionModal` sobe com o teclado como o `ModalSheet` (`statusBarTranslucent` + `KeyboardAvoidingView behavior="padding"`); "Excluir / Salvar Alterações" e os seletores ficam alcançáveis acima do teclado e Voltar/ESC fecha o teclado antes do modal.

## ▶ Retomar daqui (ponto de parada 2026-12-28, v3.0.0)

- **Doze etapas, um PR cada, com a tag `v3.0.0-etapa.N` no merge.** Para voltar a um ponto: `git checkout v3.0.0-etapa.N`.
  - 1: cópia automática do banco antes de atualizar e fim das conquistas; 2: conta padrão por forma de pagamento; 3: escolha de categoria em folha inteira e forma de pagamento nos avisos;
  - 4: Análises no Planejar; 5: Início enxuto e previsão única; 6: navegação, cabeçalhos e Ajustes; 7: Extrato, Carteira, Categorias e folhas de edição compactos;
  - 8: três modos da casa, orçamento da casa e conexão do casal; 9: primeiro uso guiado e revisão da semana; 10: viagem ou evento, simulador e Pix do acerto; 11: widgets; 12: documentação, amostra do banco e publicação.
- **Antes da 3.0.0 o sync do casal não funcionava no aparelho:** o Hermes não tem Web Crypto e os testes rodavam no Node. Quem já estava pareado cria um convite novo.
- **Voltar para a 2.2.0** exige desinstalar e restaurar um backup: o Android não instala uma versão menor por cima.
- **Próximos:** validar o Drive e dois celulares reais (com o usuário). Ideias novas: comece por `fintech-product-ideation` e escreva a especificação no `BACKLOG.md` antes do código.

## Ponto de parada 2026-12-16 (v2.2.0)

- **v2.2.0:** o roteiro v2.2 do `BACKLOG.md` está completo. Entraram, por PR:
  - #9 base sólida; #10 motor de casamento (v19); #11 comprovante → lançamento; #12 fluxo de caixa; #13 fixas detectadas e parcelas em aberto; #14 ajustes do emulador;
  - #15 "Fotografar cupom"; #16 conciliação de extrato; #17 lançar por voz;
  - #18 aporte programado (v20); #19 despesas anuais provisionadas (v21); #20 pendências do Lançar (teclado do valor mantém o topo, atalho "Lançar por voz" no ícone, fixa nova sem lançar a cobrança).
- **Publicar:** PR de versão (`app.json` 2.2.0 / versionCode 4) → APK da `main` pela skill `local-android-apk-build` → `gh release create v2.2.0` com o APK e o SHA-256.
- **Próximos:** só as ideias da v3.0 no fim do `BACKLOG.md` e o #23 (simulador de parcelamento). Nada especificado ainda: comece por `fintech-product-ideation` e escreva a especificação no `BACKLOG.md` antes do código.
- **Testes de aviso no emulador** (aporte, fixas, teto): o usuário muda a data do emulador; ao terminar, religue `auto_time` e `auto_time_zone` (`adb shell settings put global auto_time 1`).

## Ponto de parada 2026-12-15 (v2.1.0)

- **v2.1.0 publicada:** todos os PRs do roteiro (#5A, Etapa 0, #6, #6B, #5B, #7 e #8) estão na `main`, e o APK `paoduro-v2.1.0.apk` está nas Releases do `pao-duro`.
- **Testar a captura no emulador:** build com `EXPO_PUBLIC_NOTIFICATION_SHELL_TEST=1`, depois `adb shell cmd notification allow_listener com.lucasteixeira.budgetcontrol/expo.modules.notificationcapture.NotificationCaptureService` e `adb shell cmd notification post -t "[nubank] Compra aprovada" t1 "Compra de R$ 12,34 em PADARIA X"`; o resumo da ingestão sai no `logcat` (`ReactNativeJS`, prefixo `[captura]`).
- **PR #10 "motor de casamento"** (branch `feat/pr10-motor-casamento`, empilhada sobre o PR #9): `src/domain/matching/findMatches.ts` é o motor único para achar lançamento repetido (external_id; ou centavos iguais, mesmo sentido, ±3 dias ou ±3 min com hora, conta compatível e texto parecido). `findSavedDuplicate` e a fusão Wallet ↔ emissor da captura já o usam. Migration v19 `external_id`; OFX grava o FITID e nunca o importa duas vezes. Próximo: PR #11 (comprovante → lançamento) passa por `findMatches`.
- **PR #11 "comprovante → lançamento"**: o Pão Duro aparece em Compartilhar (imagem, PDF ou texto; plugin `plugins/withReceiptShare.js`). O módulo local `modules/receipt-import/` lê o intent e faz OCR no aparelho (ML Kit; PDF passa pelo `PdfRenderer`). `src/domain/receipts/parseReceipt.ts` extrai valor, sentido, data, hora e recebedor; `useSharedReceipt` (no layout das abas) entrega o rascunho por `receiptDraftStore`, e `useReceiptPrefill` preenche o Lançar e avisa via `findMatches` se já estiver lançado. Nunca salva sozinho. O chip "Fotografar cupom" no Lançar (`useReceiptCamera`) usa o mesmo leitor (`receiptReader.ts`).
- **PR #17 "lançar por voz"**: chip "Falar" no Lançar. O módulo local `modules/voice-input/` abre o reconhecedor do Android (pt-BR, preferência offline, sem permissão de microfone no app). `src/domain/voice/parseVoiceLaunch.ts` tira valor, sentido, categoria, subcategoria e forma de pagamento da frase; `useVoiceLaunch` preenche o Lançar e nunca salva sozinho.
- **PR #12 "fluxo de caixa projetado"**: `src/domain/cashflow/projectCashFlow.ts` (TDD) monta o saldo dia a dia dos próximos 60 dias a partir das contas sem investimentos, somando fixas pendentes fora do crédito, faturas a vencer (mesma leitura do Calendário) e receitas que se repetiram nos dois meses anteriores. `useCashFlowProjection` + `CashFlowCard` no Início mostram o dia mais apertado ou o primeiro dia no vermelho.
- **PR #13 "fixas detectadas e parcelas em aberto"**: `src/domain/commitments/` (TDD). `detectFixedCandidates` sugere virar fixa o gasto que caiu 1 vez por mês em 3 dos últimos 4 meses, com valor estável (±15%); `detectFixedPriceIncreases` avisa quando uma fixa ficou mais cara (> 5% e > R$ 2). Aparecem no topo do modal de Fixas (`src/components/fixed/DetectedFixedSection.tsx`). `getOpenInstallments` soma as parcelas que ainda vão vencer, por mês de vencimento da fatura, no card "Parcelas em aberto" do Planejar (`src/components/plan/OpenInstallmentsCard.tsx`). O card de fluxo de caixa passou a mostrar "Hoje" e "No dia mais apertado", e prevê cada receita repetida do mês.
- **PR #9 "v2.2 base sólida"** (branch `chore/pr9-base-solida`):
  - regra do resto nas parcelas (`splitInstallmentCents`);
  - `withAlpha` no lugar de `${color}22`, e `<ProgressBar>` em Conquistas e `FinancialHealthCard`;
  - itens do Calendário tocáveis;
  - bloqueio com digital (`components/security/AppLockGate.tsx`, chave `app_lock_enabled`, só no aparelho);
  - remoção de dependências sem uso;
  - gerador de dados fictícios (`scripts/gerar-dados-ficticios.mjs`).
- **Próximos:** o roteiro v2.2 → v3.0 no fim do `BACKLOG.md`. O #29 (Pluggy) foi descartado.

## Ponto de parada anterior (2026-12-03)

- **PR #4 pronto para merge** (`feat/pr4-design-system-ergonomics` → `main`; validado no WSL e no `emulator-5554`). Banco segue na **v17**.
- **Próximo passo:** iniciar o **PR #5A (Motor Kotlin + SQLite + TDD da Captura de Notificações)** no Claude Code, a partir da `main` atualizada.
  - A especificação fechada está no item 28 do `BACKLOG.md`: Opção B Híbrida de 5 intenções, Swile como 2 contas comuns, `Instituição + Modalidade`, UX Híbrida Calma com lote e `Desfazer`, compartilhadas sempre em revisão, e Gravador de Diagnóstico.
  - Depois vem o item 29 (Open Finance BYOK / Meu Pluggy).
- **Cache de build pronto (`keep-cache`):** `C:\pd` (clone), junction `C:\asdk` e `C:\pd\android` (prebuild com `local.properties` e `CMAKE_OBJECT_PATH_MAX=250`). Antes do próximo build: atualizar `C:\pd` para a branch nova (`git fetch` + `checkout -B`); usar a skill `.claude/skills/local-android-apk-build`. Keystore e credenciais não ficam em disco.
- **Pendência externa:** cliente OAuth Android (pacote + SHA-1 da chave EAS) no Google Cloud para o login do Drive.

## PR #4 — design system e ergonomia (2026-12-03, branch `feat/pr4-design-system-ergonomics`)

- **Commit 1 (`MoneyText` e privacidade completa):**
  - Criado `<MoneyText>` (`src/components/ui/MoneyText.tsx`, exportado em `src/components/ui/index.ts`) com `tabular-nums`, suporte a `variant`, `prefix`, `suffix`, `signed` e máscara automática pelo Modo Privacidade (`useFinancial().isPrivacyMode` ou prop `privacy`). O texto vem da função pura `formatMoneyDisplay` (`src/utils/moneyDisplay.ts`, testada em `src/utils/__tests__/moneyDisplay.test.ts`), que decide o sinal em centavos (`currencyMath`).
  - Migrados os componentes e telas para `<MoneyText>` (Início, Extrato, Carteira, Planejar, A Dois, Calendário, Importar, Lançar, Fechamento do Mês, widgets e modais) e reforçado o Modo Privacidade em `PayInvoiceSheet` (inicia em 0, hints mascarados), `IncomeSheet` (inicia em 0 sem vazar/sobrescrever valores), `OpeningBalanceSheet` (botão mascarado), `CoupleGoalSheets` (botão mascarado), `cards.tsx`/`goals.tsx` (`ConfirmActionModal` mascarado) e `MonthlyHistoryChart` (`accessibilityLabel` mascarado).
- **Commit 2 (rolagem de modais, troca de mês, alvos >= 48dp e cabeçalho do Início):**
  - **Rolagem de modais no Android:** substituído o `<Pressable onPress={(e) => e.stopPropagation()}>` envolvente por `<View style={styles.backdrop}><Pressable style={StyleSheet.absoluteFill} onPress={onClose} /><View style={styles.card}>` em `FixedExpensesModal`, `PaymentMethodsModal`, `CategoryEditModal`, `BackupModal` (`+ keyboardShouldPersistTaps="handled"`), `EditTransactionModal` e `<View>` interno em `DateTimePickerModal`.
  - **Troca de mês no Extrato:** `useStatementList` separa `isInitialLoading` (`page.key === ''`) de `isUpdating` (`page.key !== '' && page.key !== queryKey`), mantendo os itens anteriores visíveis até a nova carga chegar; `transactions.tsx` esmaece os itens anteriores com um véu da cor do fundo sobreposto a cada item (opacidade 0 → 0.55, `withTiming` de 150 ms no reanimated, `pointerEvents="none"`; baixar a opacidade do próprio item deixava vazar as ações de swipe por baixo) e mostra um `ActivityIndicator` discreto no resumo durante `isUpdating`.
  - **Alvos de toque `>= 48dp`:** `layout.touchTarget` atualizado para `48` em `src/theme/spacing.ts`, `Button` (`sm` com `hitSlop={6}`), `IconButton` (aceita `hitSlop`), `InfoHelpButton` (`hitSlop={12}`), `TopHudHeader`, `MonthSelector`, `DashboardPeriodFilter`, `CategoriesHeader`, `CategoryCard`, `OptionPickerModal`, `FixedExpensesModal`, `PaymentMethodsModal`, `CategoryEditModal` e `BackupModal`.
  - **Botões zerados desabilitados:** `TransferSheet` (`Guardar` / `Resgatar` / `Transferir`), `PayInvoiceSheet` (`Confirmar pagamento`) e `(tabs)/index.tsx` (`Salvar` / `Guardar` / `Resgatar`) ficam desabilitados enquanto `cents <= 0`.
  - **Cabeçalho enxuto do Início:** `TopHudHeader` mostra sempre Nuvem, Olho e Ajustes; o `actions` do Início (`HomeQuickActions` em `HomeToolbar.tsx`) virou um botão `⋯` que abre um `OptionPickerModal` com Calendário, Relatório em PDF, Importar extrato e ajuda. `InfoHelpButton` aceita modo controlado (`visible`/`onClose`, sem o gatilho `?`).
- **Commit 3 (polish pós-QA):**
  - o véu sobreposto do Extrato substitui a opacidade do item;
  - `OptionPickerModal` ganhou a prop opcional `hideSelectionIndicator` (padrão `false`), que esconde o círculo de seleção. O menu `⋯` do Início a usa, porque é uma lista de ações e não uma escolha.

## PR #3 — confiabilidade (2026-11-25, branch `fix/pr3-sync-v4-reliability`)

- `283249c` sync do casal v4 (ver Database e Sync). `GDRIVE_CONFIG` mudou para `services/driveConfig.ts` (sem dependência nativa, carrega no Jest).
- `4ab4ff4` "Restaurar padrões" = `db/reset.ts` (`resetDatabaseToDefaults`): uma transação, reaproveita a restauração de backup, termina no `seedEssentials`, não desfaz o pareamento. `Button` com trava síncrona (`utils/pressLock.ts`: assíncrono trava até a promise terminar; síncrono, 500 ms).
- `df8eb66` P2: Ajustar saldo nasce vazio com privacidade ligada; botão e toast do Lançar mascarados; `domain/projection.ts` corrige a projeção da visão rateada; request-ID em `reloadAnalytics` e `useSettlementPreview` (totais em centavos, "hoje" atualiza no foco/retorno do app); despesa fixa começa no mês da data escolhida; `getLocalDateISO`/`monthKeyOfDate` em `formatters.ts` (backup e OFX com data local); limpeza de timer no scanner e de effect no `DateTimePickerModal`.
- `781bc21` docs. Validado no `emulator-5554` (APK `paoduro-pr3.apk`, `logcat` limpo) e **mesclado na `main`** em 2026-11-25. Banco atual **v17**. Próximo: PR #4 (ver "Retomar daqui").


## PR #6 — correções (2026-12-14, branch `fix/pr6-correcoes`)

- **Importação de extrato atômica:** `StatementImportRepository.importBatch` (`src/db/repositories/`) grava o lote num único `withTransactionAsync`, com `insertWithinTransaction` e aprendizagem de regras dentro dele. Ícone e cor vêm da categoria que a regra escolheu. A importação aceita cartão ("É fatura de cartão?"). Teste: `src/db/__tests__/statementImport.test.ts`.
- **Conciliação de extrato (PR #16):** `src/domain/reconciliation/reconcileStatement.ts` casa as linhas 1 para 1 por `findMatches` (FITID ou hash de importação primeiro). Só as faltantes são importadas; "Ajustar saldo do app" usa `adjustAccountBalance`. Lançamentos importados ficam sem conta (histórico) e casam pela chave.
- **UX (PR #16):** "Virar fixa" confirma com vibração e "{nome} virou fixa." por 4 s; no Lançar com teclado aberto, `LaunchShortcuts compact` mantém "Fotografar cupom" e "Repetir último" numa linha.
- **Scanner de cupom removido** (`scanner.tsx`, `ScannerResultCard`, entradas no Lançar e no lançamento rápido): o OCR era simulado. A leitura real ficou no item 30 do `BACKLOG.md`.
- **Modo Privacidade nas folhas de edição:** `MoneyField` ganhou `concealed`, e o novo `ConcealedMoneyButton` (`ui/FormFields.tsx`) mostra a máscara até um toque. Sem toque, o valor salvo não muda. Aplicado em caixinha, limite do cartão, teto da categoria, meta do casal e despesas fixas.
- **"Repetir hoje"** só em receita e despesa comuns (`canRepeatToday` em `utils/classification.ts`), com trava e toast "Desfazer" de 5 s (`RepeatUndoToast`, via a nova prop `overlay` do `ScreenContainer`).
- **Guardas e erros visíveis:**
  - request-ID em `loadSharedSummary` e em `settings.tsx`;
  - `useMonthClose` expõe `loadError` e `retryLoad`, e o Fechamento mostra erro com "Tentar de novo" em vez de um mês vazio;
  - leituras que falhavam em silêncio agora chamam `console.warn`.
- **Travas e ergonomia:**
  - `useRef` no Salvar da edição de lançamento, que também fica desabilitado com valor zero;
  - alvos de 48dp nas setas e no título do mês do seletor de data, nas cores e ícones das formas de pagamento, nas cores da categoria e nas células do Calendário;
  - remover comprovante pede confirmação (`ConfirmActionModal`).

## PR #6B — avisos e lançamento de contas fixas (2026-12-15, branch `fix/pr6b-lembretes-fixas`)

- **Plano puro** (`src/domain/reminders/`, teste em `__tests__/reminders.test.ts`):
  - `planFixedReminders`: os 2 próximos vencimentos não lançados de cada fixa ativa, id `fixed:<id>:<data>`, às 9h15; se a antecedência já passou, avisa no próprio vencimento;
  - `planInvoiceReminders`: faturas fechada e aberta com saldo, às 9h;
  - `describeReminder`: texto sem valor ("Vence hoje/amanhã/em dd/mm. Toque para lançar.");
  - `fixedLaunch.ts`: `buildFixedOccurrence` (lançamento com `fixed_expense_id`, conta/cartão na ordem do Lançar) e `fixedLaunchDate`.
- **Agendamento automático:** `useReminderSync` (montado em `(tabs)/_layout.tsx`) replaneja ao abrir, ao voltar ao app e depois de mudanças em fixas, cartões, lançamentos ou preferências (debounce de 1,5 s). Pede permissão sozinho no máximo uma vez por sessão, e só quando há conta a avisar. `updateNotificationPrefs` agora só grava.
- **Lançar pelo aviso:** `useReminderResponses` trata o toque (também na abertura a frio). Conta fixa abre `FixedLaunchHost` (`components/launch/FixedLaunchSheet.tsx`, aberto por `requestFixedLaunch` de `hooks/fixedLaunchStore.ts`); fatura abre a Carteira. A folha só deixa mudar o valor e bloqueia se o vencimento já foi lançado.
- **Botão "Lançar"** (`LaunchFixedButton`) nas fixas de "Próximas contas" e do Calendário (`ScheduledItem.fixedExpenseId`, `UpcomingBill.fixedExpenseId`).
- **Ajustes › Lembretes:** opção "No dia" (antecedência 0, `parseReminderDaysBefore`).


## PR #8 — alerta de teto do orçamento (2026-12-15, branch `feat/pr8-alerta-teto`)

- **Domínio puro** `src/domain/reminders/budgetAlerts.ts`:
  - `planBudgetAlerts` soma em centavos o gasto do mês local por categoria, só com `isExpenseClassification`, e devolve os níveis **80** e **100** de quem tem `budgetLimit`;
  - quem passa direto dos 100% recebe um aviso só, e o 100 marca também o 80;
  - `budgetAlertText` não mostra valores, porque a tela de bloqueio ignora o Modo Privacidade.
- **Disparo:** `runBudgetAlerts` (`src/domain/reminders/runBudgetAlerts.ts`), chamado pelo `useReminderSync` na mesma rodada dos lembretes, se o interruptor estiver ligado.
  - Dispara com `scheduleBudgetAlert`, que nunca pede permissão. Sem permissão, nada é gravado e o aviso sai depois.
  - Grava só o que saiu, mesmo se um disparo falhar.
- **Registro:** `app_settings.budget_alerts_sent` (JSON `{ month, keys: ['categoria:nível'] }`), só no aparelho: o backup não leva e restaurar mantém o deste aparelho. Sem migration.
- **Preferência:** `app_settings.notif_budget_alert` (padrão ligado; vai no backup), interruptor "Alerta de teto" em Ajustes › Lembretes.
- **Toque no aviso** (`data.type = 'budget_alert'`) abre o Planejar (`useReminderResponses`).
- O antigo alerta da previsão (`forecastAlert.ts`) continua à parte: ele olha a soma dos tetos, não cada categoria.

## PR #7 — polimento visual (2026-12-15, branch `feat/pr7-polimento`, mesclado)

- **Cabeçalho único:** `TopHudHeader` usa o `ScreenHeader`: logo, título e subtítulo, mais os botões de backup, privacidade e ajustes (48dp) e `actions`. O Calendário também usa o `ScreenHeader`.
- **Seletor de mês único:** `PeriodStepper` em `components/MonthSelector.tsx` (setas de 48dp, pílula central, arrastar e háptico), usado no Início (`DashboardPeriodFilter`), no Planejar e no Calendário. `shiftMonthKey` é exportado.
- **`DailySafeBudgetCard`:** só uma variante, com o valor ao lado do título. A barra só desenha as fatias com valor; sem renda, fica vazia.
- **Lançar:** com o teclado aberto, `LaunchShortcuts` some e o `LaunchHeader compact` esconde o resumo do mês.
- **Planejar:** tocar num teto abre `components/plan/BudgetLimitSheet.tsx` (`updateCategory` com `budgetLimit`; respeita o Modo Privacidade). `ProgressBar` ganhou `trackColor`.
- **`MonthlyHistoryChart`:** sem histórico, mostra um `EmptyState` em vez de sumir.
- **Higiene:**
  - `x / 100` → `fromCents` e `Math.round(x * 100)` → `toCents`;
  - tokens novos `colors.googleBlue` e `categorySwatchExtras`; a exceção de cor fixa agora é só o HTML do relatório PDF;
  - o `console.log` do relatório mensal só roda com `__DEV__`.
- **Aporte programado (#24)** (PR #18): `src/domain/savings/scheduledContribution.ts` (status do mês, aviso `contribution_reminder` às 9h30 no dia, sugestão ao lançar receita de Salário). Caixinha ganha "Guardar todo mês" (valor fixo + dia); o card mostra o mês; o toque no aviso abre o Guardar preenchido (store `src/hooks/depositRequestStore.ts`, consumido pelo Planejar). Nunca move dinheiro sozinho.
- **Despesas anuais provisionadas (#31, substitui o #25)** (PR #19): `src/domain/savings/annualProvision.ts` (`getProvisionPlan`, `resolveProvisionedGoals`, `pickProvisionWithdrawal`). Fixa com intervalo ≥ 6 meses ganha o interruptor "Guardar um pouco por mês" (`src/components/fixed/ProvisionToggle.tsx`), que cria uma caixinha vinculada. O `FinancialContext` troca o `autoAmount` dessas caixinhas pela parcela calculada (o repositório não grava esse valor), então aviso, Guardar e linha "Este mês" do #24 valem sem mudança. Card no Planejar: "Faltam R$ X para a conta de {mês}". Depois de lançar a fixa, "Pagar com a caixinha?" abre o Resgatar preenchido (`src/hooks/provisionPrompt.ts`).
