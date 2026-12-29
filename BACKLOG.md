# Backlog — implementação futura

Itens aprovados para depois dos Lotes 1–3 (ver `PROJECT-STATE.md` › Roteiro aprovado). Numeração do diagnóstico visual de 2026-11-18.

## 17. Conciliação de extrato (OFX/CSV) — ✅ PR #16

**Ficha:** impacto Alto (fecha o mês com o banco sem conferir linha a linha) · complexidade Média (sem migration: `external_id` já existe desde o PR #10) · riscos: casar errado dois gastos iguais na mesma semana (casamento 1-para-1, o de maior score primeiro) e ajuste de saldo indevido (sempre confirmado pelo usuário).

- **Conta alvo:** a conta da forma de pagamento escolhida no lote. Extrato de cartão segue o fluxo de antes, sem conciliação.
- **Casamento:** `reconcileStatement` em `src/domain/reconciliation/` usa `findMatches` (valor em centavos, mesmo sentido, ±3 dias, mesma conta, sem exigir texto, porque o banco escreve diferente). Primeiro casa por `FITID`.
- **Revisão em três grupos:** "Já no app", "Faltando no app" (só esses são importados) e "Só no app" (lançamentos da conta no período do extrato sem par no banco: possível duplicado ou ainda não compensado; só aviso).
- **Saldo:** se o OFX trouxer `LEDGERBAL`, compara com o saldo da conta e oferece "Ajustar saldo" (`ajuste_saldo`, via `adjustAccountBalance`).
- **Fora deste PR:** perfis de CSV por banco (`import_profiles`) e vínculo manual.

## 18. Detector de assinaturas recorrentes e aumento de preço — ✅ PR #13 (fixas detectadas)

**Objetivo:** encontrar cobranças mensais repetidas no histórico, avisar aumento de preço e sugerir virar despesa fixa.

- **Detecção (local, SQL + JS):** agrupar despesas por texto normalizado (título/descrição) + categoria; candidato quando há ≥ 3 ocorrências em meses distintos, intervalo médio de 28–35 dias (ou 7/365 para semanal/anual) e valor com variação ≤ 15%.
- **Aumento de preço:** comparar a última cobrança com a mediana das anteriores; alertar quando subir > 5% ou > R$ 2,00.
- **UI:** card "Assinaturas" no Planejar (total mensal, lista com próxima cobrança prevista) e selo "Recorrente" no item do Extrato. Ações: "Transformar em despesa fixa" (cria em `fixed_expenses`), "Não é assinatura" (ignora o grupo).
- **Notificação:** opcional, via `src/services/` de notificações, no aumento de preço e 1 dia antes da próxima cobrança.
- **Schema:** tabela `subscription_rules` (chave normalizada, status ativo/ignorado, último valor) — migration nova + `schema.ts` + `backupRestore.ts`.
- **Desempenho:** rodar a detecção sob demanda / ao abrir o Planejar, limitada aos últimos 13 meses.

---

# Ideação de produto (2026-11-19) — candidatos para priorização

Gerado pela skill `fintech-product-ideation` depois da refatoração (Baterias A/B e Lotes 1–2 corrigidos). Cada item tem uma **Ficha de Avaliação para Decisão Futura**. Nada aqui está aprovado ainda; a numeração continua a do diagnóstico.

| # | Funcionalidade | Área | Impacto | Complexidade |
|---|---|---|---|---|
| 22 | Regras automáticas de divisão do casal | A dois | Alto | Baixa |
| 23 | Simulador "parcelar ou pagar à vista" | Cartões | Alto | Média |
| 24 | Aporte programado nas caixinhas ("pague-se primeiro") | Caixinhas / automação | Alto | Média |
| 25 | Tetos com saldo acumulado (envelopes que rolam) | Individual | Médio | Média |
| 26 | Lançar pelo "Compartilhar" (comprovante PIX / texto do banco) | Automação | Alto | Média–Alta |
| 27 | Fechamento do mês guiado (5 minutos) | Individual / a dois | Médio | Baixa |

## 22. Regras automáticas de divisão do casal — ✅ concluído (PR #2)

- **Problema:** quem divide as contas da casa precisa ligar "Dividir esta despesa" e conferir o percentual em todo lançamento de mercado, luz e aluguel. Quando esquece, o acerto do mês sai errado.
- **Como funcionaria (UX):** em A Dois › "Regras de divisão" o usuário marca categorias ou subcategorias como "sempre do casal" (ex.: Moradia, Mercado), com "Proporcional" ou um percentual fixo. No Lançar, ao escolher a categoria, o switch já vem ligado com o selo "pela regra"; dá para desligar só naquele lançamento. As `category_rules` de texto podem sugerir a regra ("Assaí" → Mercado → dividido).
- **Impacto no uso diário:** Alto, porque elimina o passo mais esquecido do fluxo a dois.
- **Complexidade técnica:** Baixa.
  - Tabela `couple_split_rules` (category_id, subcategory, modo, my_pct): migration + `schema.ts` + `backupRestore.ts`.
  - Leitura em `useLaunchForm` (mesmo ponto de `applySharedTemplate`).
  - `normalizeForWrite` já descarta a divisão quando não há pareamento.
- **Dependências / riscos:** só faz sentido com o casal pareado. Não deve sincronizar as regras (cada aparelho tem as suas) para não criar conflito. Também é preciso evitar marcar compras pessoais na mesma categoria; o selo visível e o desligar por lançamento mitigam.

## 23. Simulador "parcelar ou pagar à vista" — ✅ v3.0.0 (PR #31, "Vale parcelar?")

- **Problema:** na hora da compra não dá para ver quanto o parcelamento compromete o limite e as próximas faturas, nem se o desconto à vista vale mais do que deixar o dinheiro rendendo.
- **Como funcionaria (UX):** no Lançar, com cartão e "Parcelas" > 1, um link "Simular" abre uma folha com:
  - valor à vista × parcelado;
  - as próximas faturas com a parcela somada (barras por mês) e o limite disponível depois da compra;
  - desconto à vista equivalente ao rendimento (CDI informado em Ajustes, padrão fixo editável).

  O resultado vem numa frase só: "Parcelar compromete R$ 380/mês até mar/2027; à vista com 5% de desconto rende mais que o CDI".
- **Impacto no uso diário:** Alto para quem usa cartão como principal meio de pagamento.
- **Complexidade técnica:** Média.
  - Reaproveita `billing.ts` (`getCardInvoiceState`, ciclos) e as compras futuras já calculadas (`futureTotal`).
  - Matemática em centavos (`currencyMath`).
  - Sem schema novo; só a taxa de referência em `app_settings`.
- **Dependências / riscos:** a taxa de rendimento é uma estimativa e precisa estar clara na tela para não parecer recomendação financeira. Os ciclos de fechamento perto do dia de corte precisam bater com a fatura real.

## 24. Aporte programado nas caixinhas ("pague-se primeiro") — ✅ PR #18

- **Problema:** as caixinhas só crescem quando o usuário lembra de guardar. A meta mensal existe, mas nada lembra nem automatiza o aporte no dia em que o salário cai.
- **Como funcionaria (UX):**
  - Na caixinha, o usuário liga "Guardar todo mês": valor ou % da receita, dia e conta de origem (pré-selecionada pela conta vinculada).
  - No dia, uma notificação sem valores diz "Hora de guardar na caixinha Viagem". Um toque abre o Guardar já preenchido e um toque confirma.
  - Também pode ser opção "Guardar ao lançar o salário", sugerida quando entra uma receita da categoria Salário.
  - No Planejar, o card mostra "guardado este mês / previsto".
- **Impacto no uso diário:** Alto, porque cria o hábito de poupar com um toque por mês.
- **Complexidade técnica:** Média.
  - Campos novos em `savings_goals` (auto_amount, auto_pct, auto_day, auto_account_id) via migration, `schema.ts` e `backupRestore.ts`.
  - Agendamento em `services/notifications` (recalcular ao editar).
  - A transferência usa o fluxo existente `bank_to_vault`.
- **Dependências / riscos:** não deve mover dinheiro sozinho, para o saldo do app não divergir do banco: sempre confirmar. Também é preciso decidir o que acontece se a conta estiver sem saldo (avisar e adiar).

## 25. Tetos com saldo acumulado (envelopes que rolam) — ↪️ substituído pelo #31 (despesas anuais provisionadas)

- **Problema:** o teto mensal zera todo mês. Quem gasta menos em Lazer num mês não "ganha" para o seguinte, e gastos sazonais (presentes, IPVA) estouram o teto do mês em que caem.
- **Como funcionaria (UX):**
  - Na edição da categoria, uma opção "Acumular sobra para o mês seguinte" (com limite opcional, ex.: até 3× o teto).
  - Os Tetos do Planejar mostram "R$ 300 + R$ 120 acumulados".
  - O estouro pode consumir o acumulado antes de ficar vermelho.
  - Um mini-histórico mostra a sobra de cada mês.
- **Impacto no uso diário:** Médio. Muda como quem usa tetos planeja os meses irregulares.
- **Complexidade técnica:** Média.
  - O acumulado é derivado: soma (teto − gasto) dos meses anteriores desde a ativação, limitado. Sem tabela de saldos, só `categories.rollover_enabled`, `rollover_cap` e `rollover_since`.
  - O cálculo fica em `utils/` com cache por mês.
  - As cores de teto e a previsão (`forecast.ts`) passam a usar o teto efetivo.
- **Dependências / riscos:** mudar o teto no meio do caminho altera o histórico derivado; é preciso guardar o teto vigente por mês ou aceitar recálculo. Também pode confundir quem não ativar; o padrão é desligado.

## 26. Lançar pelo "Compartilhar" (comprovante PIX / texto do banco) — ✅ PR #11

- **Problema:** o momento de anotar o gasto é logo depois do pagamento, mas o usuário está no app do banco. Abrir o Pão Duro e digitar tudo é o atrito que mais faz esquecer lançamentos.
- **Como funcionaria (UX):**
  - No comprovante do PIX ou na notificação copiada, "Compartilhar → Pão Duro".
  - O app abre o Lançar preenchido com valor, recebedor (título), data/hora e categoria sugerida pelas `category_rules`.
  - O usuário só confere e salva.
  - Com imagem (print do comprovante), anexa como comprovante local; se o OCR não estiver disponível, só o texto vale.
- **Impacto no uso diário:** Alto. É o maior ganho de velocidade possível sem integração bancária.
- **Complexidade técnica:** Média–Alta.
  - Receber intent de compartilhamento exige config plugin (intent filter `SEND` text/plain e image/*) e dev build. Verificar o módulo recomendado na doc do SDK 58 antes.
  - Parser de textos de comprovante dos principais bancos em `utils/` (regex de valor `R$`, data, "Para:"/"Recebedor").
  - Roteamento para o Lançar via Expo Router com parâmetros.
- **Dependências / riscos:** os formatos de texto mudam por banco e versão, então o parser precisa ser tolerante, sempre revisável e com testes de amostra. Imagem sem OCR on-device não extrai valor (OCR local seria um passo futuro). Os dados compartilhados ficam só no aparelho (local-first).

## 27. Fechamento do mês guiado (5 minutos) — ✅ concluído (PR #2)

- **Problema:** os recursos de fechamento estão espalhados (despesas fixas não lançadas, faturas a pagar, caixinhas, acerto do casal, backup) e o usuário não sabe se "terminou" o mês.
- **Como funcionaria (UX):** no último dia útil / primeiro dia do mês, um card no Início "Fechar Outubro" abre um passo a passo com checklist. Cada passo resolve com 1 toque ou é marcado como "pular":
  1. fixas pendentes (lançar em lote);
  2. faturas fechadas a pagar;
  3. saldo das contas confere? (oferece `ajuste_saldo`);
  4. sobra do mês → guardar em caixinha;
  5. acerto do casal (se pareado);
  6. backup no Drive.

  No fim, um resumo de uma tela (resultado, % poupado, maiores variações) que pode virar o PDF mensal.
- **Impacto no uso diário:** Médio. É mensal, mas fecha a lacuna de dados incompletos que distorce previsões e tetos.
- **Complexidade técnica:** Baixa.
  - Orquestra recursos existentes (`getPendingDueDates`, `getCardInvoiceState`, `settleMonth`, `GoogleDriveService`, `monthlyReport`).
  - Estado do checklist em `app_settings` (`month_close_<AAAA-MM>`).
- **Dependências / riscos:** não pode virar notificação insistente: um card + no máximo 1 lembrete. Os passos dependem de recursos opcionais (casal, Drive) e precisam sumir quando não se aplicam.

---

# Automação bancária e captura inteligente (2026-12-02)

Itens estruturados de automação financeira *local-first* a custo operacional **R$ 0**, preservando privacidade e controle de credenciais no aparelho.

## 28. Captura de Notificações Android + Fila de Aprovação — ✅ PR #5 (5A e 5B feitos; falta confirmar os textos reais de cada banco)

- **Objetivo:** interceptar localmente notificações de compras, PIX e movimentações bancárias no Android e enfileirá-las para revisão e lançamento com 1 toque, eliminando o atrito de digitação manual.
- **Módulo nativo Android (Kotlin, 100% local e offline, custo R$ 0):**
  - Serviço nativo `NotificationListenerService` empacotado localmente (Expo Module + config plugin), processando tudo *on-device* sem tráfego externo.
  - Cobertura estruturada em **2 níveis**:
    - **Emissores Tier 1:** Nubank, Itaú / Itaú Cartões, Swile, Banco do Brasil, Caixa / Caixa Tem e BTG Pactual.
    - **Carteiras Tier 2:** Samsung Wallet e Google Wallet.
- **Barreira anti-duplicidade em 3 camadas:**
  1. **Dedup técnico do Android:** descarte de reenvios, atualizações idênticas e notificações agrupadas de resumo (`FLAG_GROUP_SUMMARY` / chave técnica + janela curta).
  2. **Fusão / coalescência inteligente Wallet ↔ Emissor:** casamento automático por **valor exato em centavos** (`currencyMath`) + **janela de ±3 min** + **similaridade de estabelecimento** (`normalizeText`), unificando os metadados em um único item da fila e evitando lançamento duplo ao pagar via NFC com Swile ou cartão bancário no Samsung Wallet / Google Wallet.
  3. **Verificação contra lançamentos salvos e filtro de ruído:** alerta visual quando já houver lançamento compatível em `transactions` (mesmo valor em centavos e data próxima) e filtro na origem contra ruído não transacional (códigos OTP/2FA, promoções, informes de fatura/limite e compras negadas).
- **Fila de aprovação e UX (1 toque):**
  - Aprovação individual ou em lote com 1 toque (persistência atômica via `withTransactionAsync`).
  - Pré-preenchimento automático de **conta ou cartão** combinando pacote do aplicativo emissor/carteira + últimos 4 dígitos do cartão.
  - Sugestão automática de categoria/subcategoria via `category_rules` e histórico de estabelecimentos.
  - Aplicação automática das **regras de divisão do casal (Item 22 / `couple_split_rules`)** quando o pareamento estiver ativo.
  - Guia visual passo a passo no app para conceder permissão de leitura de notificações e liberar **"Configurações restritas"** no Android 13+ (exigido para APKs instalados fora da Play Store).
- **Qualidade:** TDD obrigatório para os parsers por banco/carteira, motor de coalescência (±3 min / centavos) e filtros de ruído.

### Especificação fechada do PR #5 (decisões de 2026-12-03)

Decisões tomadas antes de começar o código. Elas valem sobre o texto acima quando houver conflito. O que não está listado aqui (nomes exatos, telas e campos) fica **a detalhar no PR #5A**, sem decidir de antemão.

- **Classificação: Opção B Híbrida de 5 intenções.** Cada notificação capturada é classificada em uma de 5 intenções antes de entrar na fila. A lista final das intenções e suas regras é definida e coberta por testes no PR #5A.
- **Swile como 2 contas comuns.** O Swile **não** ganha um tipo especial: é cadastrado como duas contas comuns em `accounts`. O mapeamento de cada saldo para a sua conta fica a detalhar no PR #5A.
- **Vínculo por `Instituição + Modalidade`.** A notificação é ligada a uma conta ou cartão pelo par instituição + modalidade, e não só pelo pacote do app. Isso substitui o "pacote + últimos 4 dígitos" do texto acima como chave principal; os 4 dígitos continuam como desempate quando existirem.
- **UX Híbrida Calma:**
  - a captura não interrompe: nada de notificação insistente nem alerta por item;
  - a aprovação em lote tem `Desfazer`;
  - lançamentos **compartilhados** (rateio do casal) **sempre passam pela revisão** e nunca são aprovados automaticamente nem em lote sem conferência.
- **Gravador de Diagnóstico.** Modo opcional que registra localmente as notificações recebidas e o resultado do parser, para criar casos de teste de novos bancos e investigar falhas. Fica só no aparelho, desligado por padrão e com dados sensíveis mascarados; os detalhes ficam no PR #5A.
- **Fatiamento:**
  - **PR #5A — Motor Kotlin + SQLite + TDD da Captura de Notificações:**
    - `NotificationListenerService` com Expo Module e config plugin;
    - tabela da fila com migration > 8, `schema.ts` e `backupRestore.ts`;
    - parsers, classificação das 5 intenções, dedup/coalescência e filtros de ruído, tudo com TDD (`Red → Green → Refactor`).
  - **PRs seguintes (#5B…):** a UI da fila (Híbrida Calma, lote com `Desfazer`), o guia de permissões e o Gravador de Diagnóstico na interface.
### Como o PR #5A ficou no código (2026-12-14, branch `feat/pr5a-captura-notificacoes`)

- **As 5 intenções:** `compra`, `saida_pix_ted`, `entrada`, `transferencia_propria` (guardar/resgatar em caixinha) e `pagamento_fatura` (`classifyIntent.ts`). Só as três primeiras podem ser aprovadas direto; as outras duas entram na fila com `requires_review` e ficam para a UI do 5B.
- **Swile:** duas contas comuns, ligadas por `accounts.institution = 'swile'` e `accounts.modality` `voucher` ou `total`. O parser escolhe a modalidade pelo texto ("Swile Total" → `total`; o resto → `voucher`).
- **Vínculo:** `matchAccount.ts`. Crédito liga a um cartão da instituição (com mais de um, os 4 dígitos desempatam); débito/PIX ligam à conta da instituição com modalidade `conta` (ou vazia). Carteira só liga pelos 4 dígitos, e só se um cartão bater. Sem candidato único, o item fica sem conta e pede escolha na aprovação.
- **Captura nativa:** `modules/notification-capture/` (Expo Module local, Kotlin). O manifest da biblioteca declara o `NotificationListenerService`, então não foi preciso config plugin. Allowlist em `SharedPreferences` (o JS manda a lista de `institutions.ts`); com o modo de teste (`__DEV__` ou `EXPO_PUBLIC_NOTIFICATION_SHELL_TEST=1`) aceita também `com.android.shell`, com o banco no prefixo do título: `[nubank] Compra aprovada`.
- **Fila:** tabela `notification_inbox` (v18), só no aparelho: fora do backup e do sync do casal, e limpa ao restaurar ou resetar. `NotificationInboxRepository`: `ingest`, `listPending`, `updateSuggestion`, `approve` (lote atômico com `batchId`), `undoBatch` e `dismiss`.
- **Ficou para o 5B (feito abaixo):** tela da fila, guia de permissão (incluindo "Configurações restritas" do Android 13+), Gravador de Diagnóstico e confirmação dos textos reais de cada banco (os parsers usam formatos conhecidos, marcados como "a confirmar").

### Como o PR #5B ficou no código (2026-12-15, branch `feat/pr5b-tela-captura`)

- **Tela:** `src/app/notification-inbox.tsx` (Ajustes › Ferramentas › Notificações do banco). Guia de permissão (`CapturePermissionGuide`, com o passo das "Configurações restritas" só no Android 13+), lista com seleção dos prontos, "Lançar N selecionados" num lote atômico e faixa com `Desfazer` (`undoBatch`).
- **Estado de cada aviso:** `domain/notifications/inboxView.ts`. "Registre na Carteira" (transferência própria e pagamento de fatura: nunca lançados pela fila), "Escolha a categoria", "Escolha a conta" (entrada sem conta), "Confira a divisão" (casal) e "Pronto". Só os prontos entram no lote.
- **Revisão um por vez:** `approve(db, [id], { reviewed: true })` aprova um item que pedia revisão; com mais de um id lança erro. A folha (`InboxItemSheet`) troca categoria, subcategoria e conta ou cartão (`updateLink`: entrada não vai para cartão; conta/cartão inativo é recusado).
- **Início:** `components/home/InboxHomeNotice.tsx`, uma pílula com a contagem (`countPending`), que some com a fila vazia.
- **Gravador de Diagnóstico:** `domain/notifications/diagnostics.ts` + `NotificationDiagnosticsRepository`. Desligado por padrão; guarda até 100 registros com dígitos, nomes e e-mails mascarados; as chaves ficam só no aparelho (`DEVICE_ONLY_SETTING_KEYS`). "Compartilhar como casos de teste" gera blocos `it(...)` para a skill `novo-parser-de-banco`.
- **E2E:** `.maestro/captura-notificacao.yaml` (aviso falso pelo `adb`, sai da fila sem virar lançamento).

- **Open Finance fica fora:** o item 29 (Meu Pluggy) foi descartado em 2026-12-15.

## 31. Despesas anuais provisionadas (substitui o #25) — ✅ PR #19

- **Problema:** IPVA, IPTU e seguro caem de uma vez e estouram o mês. O certo é separar um pouco todo mês.
- **Como funciona:**
  - Numa fixa com intervalo de 6 meses ou mais (anual ou personalizada), o editor de Fixas ganha "Guardar um pouco por mês". Ligar cria uma caixinha com o nome da fixa, sem meta, vinculada a ela (`savings_goals.provision_fixed_id`, v21).
  - **Parcela do mês** = (valor da fixa − saldo da caixinha no início do mês) ÷ meses até o vencimento, contando o mês atual. Fica em centavos, arredondada para cima, e nunca é negativa.
    - O alvo é o próximo vencimento ainda não lançado. Depois de lançado, passa para o seguinte.
  - **Reaproveita o aporte programado (#24):** a caixinha usa o `autoDay` (padrão 5), e o valor do mês é o calculado. Com isso vêm o aviso "Hora de guardar", o Guardar preenchido e a linha "Este mês".
  - O card da caixinha no Planejar mostra uma barra e "Faltam R$ X para a conta de fevereiro" ou "Conta de fevereiro garantida". A edição da caixinha esconde meta, prazo e valor do mês (vêm da fixa) e deixa só o dia do lembrete.
  - Ao lançar a fixa (`FixedLaunchSheet`), se a caixinha tiver saldo, o app pergunta "Pagar com a caixinha?" e abre o Resgatar preenchido com o valor lançado, limitado ao saldo (`pickProvisionWithdrawal`). Nunca move sozinho.
  - Desligar mantém a caixinha e o dinheiro, e só tira o vínculo e o aporte.
- **Código:** `src/domain/savings/annualProvision.ts` (puro, com TDD), migration v21, `schema.ts` e `backupRestore.ts`. Caixinhas não vão no sync do casal.

## 30. Leitura de cupom fiscal real (OCR on-device) — ✅ PRs #11 e #15 (OCR no aparelho e botão "Fotografar cupom")

- **Contexto:** a tela `scanner.tsx` simulava a leitura: sorteava loja e valor e dizia "Cupom lido com sucesso!". Saiu no PR #6, porque um valor inventado gravado como lançamento é pior que não ter o recurso.
- **Como funcionaria:** fotografar o cupom ou a nota → OCR no aparelho (Google ML Kit Text Recognition, sem nuvem) → extrair total, data e estabelecimento (CNPJ/nome) → abrir o Lançar preenchido para o usuário conferir e salvar, com a foto anexada como comprovante.
- **Complexidade técnica:** Média–Alta.
  - Expo Module local (`modules/`) ou biblioteca compatível com o SDK 58 e a New Architecture; verificar antes de escolher.
  - Parser do texto do cupom (TOTAL, VALOR A PAGAR, data, CNPJ) em `utils/`, com TDD e amostras sem dados reais.
  - Pode reaproveitar o fluxo "Lançar preenchido" do item 26 e do PR #6B.
- **Regras:** nunca salvar sem confirmação; categoria pelas `category_rules`, nunca `categories[0]`; botão Salvar com `pressLock` e desabilitado com valor `<= 0`.

---

# Roteiro aprovado em 2026-12-15 (v2.2 → v3.0)

O item 29 (Open Finance / Meu Pluggy) foi **descartado**. **Situação na v2.2.0:** os itens 1 a 6 abaixo estão feitos (PRs #9 a #20); só as ideias da v3.0 continuam em aberto, com o #23 (simulador de parcelamento).

Ordem em que os PRs entraram:

1. **v2.2, base sólida (PR #9):** regra do resto nas parcelas, `withAlpha`, `<ProgressBar>`, Calendário tocável, dependências sem uso removidas, bloqueio com digital, gerador de dados fictícios para o emulador e fluxo Maestro do alerta de teto.
2. **Motor único de casamento** (`src/domain/matching/`) e `transactions.external_id`. Hoje há dois motores de deduplicação: o `importHash` da importação e a coalescência da fila de notificações. Toda entrada nova (comprovante, conciliação) passa por ele.
3. **Comprovante → lançamento (#26 + #30):**
   - No Android, "Compartilhar" com o Pão Duro funciona para imagem, PDF ou texto.
   - Imagem e PDF passam pelo OCR no aparelho (ML Kit); texto vai direto ao parser.
   - O Lançar abre preenchido e a pessoa confere; nunca salva sozinho.
   - Dentro do app, um botão "Fotografar cupom".
4. **Fluxo de caixa projetado (60 dias):** a linha do tempo do saldo por dia mostra "seu dia mais apertado é…". Reaproveita `forecast.ts`, `projection.ts`, `recurrence.ts` e `billing.ts`.
5. **Fixas detectadas (#18, reformulado):** as assinaturas aparecem dentro das Fixas, e não num card separado, com alerta de aumento de preço. Vem junto o card **"Parcelas em aberto"** (#23 sem CDI na primeira versão).
6. **Depois:**
   - conciliação de extrato (#17): a importação já existe, falta a revisão e o ajuste de saldo;
   - lançar por voz offline (✅ PR #17);
   - aporte programado (#24), só com valor fixo;
   - **despesas anuais provisionadas**, que substituem os envelopes do #25.

**Ideias para a v3.0:**
- widget "Para gastar hoje";
- Pix do acerto do casal (BR Code estático gerado no aparelho);
- inflação pessoal;
- revisão semanal de 2 minutos, com gastos fora do padrão;
- modo Evento/Viagem;
- selo de saúde dos dados (backup e conciliação);
- metas do casal com aporte proporcional à renda.

---

# Widgets e web (2026-12-29) — ideias para depois da v3.1.0

- **Bloco nas Configurações rápidas do Android** (Quick Settings tile): abrir "Nova despesa" ao puxar a barra de notificações, sem voltar à tela inicial. Impacto Médio · complexidade Baixa (`TileService` no módulo `home-widgets`).
- **Prévia dinâmica dos widgets** (Android 15+, `setWidgetPreview`): a lista de widgets do launcher mostra o widget com o tema da pessoa em vez de valores de exemplo. Impacto Baixo · complexidade Baixa.
- **Backup automático na web:** hoje é um arquivo baixado à mão. O Google Drive pelo navegador exige um cliente OAuth próprio para a web e renovar o acesso a cada hora. No Chrome e no Edge, gravar sempre no mesmo arquivo (File System Access) é mais simples; no Safari não existe. Impacto Alto · complexidade Média.
- **Domínio próprio para a web:** hoje o endereço `lucasteixeiraa.github.io` é dividido com o `rachai`, e "limpar dados do site" num apaga o outro. Mudar depois obriga cada pessoa a levar o backup, então quanto antes, melhor. Impacto Médio · complexidade Baixa.
- **Botão "Lançar" na linha da conta**, no widget Próximas contas grande: lançar com um toque e desfazer no app. Exige gravar no banco com o app fechado, em Kotlin; hoje o toque abre a folha pronta.
