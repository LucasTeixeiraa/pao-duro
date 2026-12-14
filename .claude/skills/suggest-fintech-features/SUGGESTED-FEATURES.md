# Proposta de Funcionalidades Fintech — BudgetControl
> Gerado pela skill `suggest-fintech-features` em: 06/11/2026  
> Arquitetura: **100% Local-First** (Expo SDK 58 / SQLite / Offline)

---

## 1. Matriz de Capacidades Atuais vs Oportunidades

| Categoria | Funcionalidade | Status Atual | Diagnóstico & Oportunidade |
| :--- | :--- | :---: | :--- |
| **Transações** | Lançamento manual | ✅ Conforme | Rápido, pré-seleção inteligente sem cliques extras. |
| **Transações** | Importação de Extratos (OFX/CSV) | ❌ Ausente | Usuário precisa digitar transação por transação manualmente. |
| **Transações** | Auto-categorização por histórico | ❌ Ausente | Falta auto-preenchimento ao digitar nomes recorrentes ("iFood", "Uber"). |
| **Transações** | Tags / Marcadores Transversais | ❌ Ausente | Impossível agrupar despesas de um mesmo evento (ex: `#ViagemRio`, `#Casamento`). |
| **Visualização** | Gráfico de Categorias e Histórico | ✅ Conforme | Gráficos de pizza, evolução mensal e formas de pagamento ativos. |
| **Cartões** | Faturas & Pagamentos parciais | ✅ Conforme | Ciclo de faturamento preciso com deduções automáticas. |
| **Metas** | Poupança e Aportes | ✅ Conforme | Controle de metas e reserva com deduções de saldo. |
| **Engajamento** | Gamificação e Conquistas financeiras | ❌ Ausente | Falta reforço positivo (streaks, badges de economia) para retenção diária. |
| **Previsão** | Calendário / Fluxo de Caixa Futuro | ⚠️ Básico | Há projeção de fim de mês no dashboard, mas falta visão diária dos próximos 30/60 dias. |

---

## 2. Pontuação e Seleção das Melhores Inovações

Avaliamos as ideias identificadas conforme a fórmula de Retorno sobre Esforço:  
$$\text{Score} = \text{Impacto (1-5)} \times (6 - \text{Esforço (1-5)})$$

| Funcionalidade | Impacto (1-5) | Esforço (1-5) | Local-First | Score | Prioridade |
| :--- | :---: | :---: | :---: | :---: | :--- |
| **1. Importador de Extratos Bancários (OFX & CSV)** | 5 | 2 | ✅ Sim | **20** | 🚀 Máxima |
| **2. Auto-Categorização Inteligente com Regras Locais** | 5 | 2 | ✅ Sim | **20** | 🚀 Máxima |
| **3. Tags / Marcadores de Projetos & Ocasiões (`#Viagem`, `#Reforma`)** | 4 | 2 | ✅ Sim | **16** | ⚡ Alta |
| **4. Gamificação de Poupança (Streaks, Desafios & Conquistas)** | 4 | 2 | ✅ Sim | **16** | ⚡ Alta |
| **5. Calendário Financeiro & Linha do Tempo de Fluxo de Caixa** | 5 | 3 | ✅ Sim | **15** | 📈 Estratégica |

---

## 3. Detalhamento das 5 Funcionalidades Propostas

---

### 🚀 Feature 1: Importador de Extratos Bancários (OFX & CSV) com Deduplicação

#### 💡 Conceito
O usuário pode compartilhar ou selecionar arquivos de extrato bancário (`.ofx` ou `.csv`) emitidos por qualquer banco brasileiro (Nubank, Itaú, Bradesco, Inter, C6, etc.). O app processa o arquivo inteiramente no dispositivo, exibe um preview com detecção de transações já cadastradas e importa dezenas de transações em 1 clique.

#### 📊 Impacto
- **Valor ao Usuário**: Elimina a maior fricção de apps de finanças pessoais (digitação manual repetitiva). Reduz o tempo de conciliação de 30 minutos para 10 segundos.
- **Engajamento**: Transforma o app em uma ferramenta essencial no início/fim de cada mês ou após o fechamento de faturas.
- **Diferenciação**: A maioria dos apps concorrentes exige Open Finance (que frequentemente desconecta e gera desconfiança de privacidade). Um importador OFX local-first é 100% privado, confiável e não depende de APIs bancárias instáveis.

#### 🏗️ Estrutura de Implementação
1. **Banco de Dados**:
   - Migration `v3`: Coluna `import_hash TEXT UNIQUE` na tabela `transactions` para deduplicação automática (`md5` ou hash simples de `date + amount + title`).
2. **Componentes & Telas**:
   - `src/app/import.tsx`: Tela de importação com seleção de arquivo via `expo-document-picker`.
   - `src/components/ImportPreviewList.tsx`: Lista de transações detectadas com checkboxes, identificação de duplicatas e seleção de categoria em lote.
3. **Lógica de Negócio**:
   - Parser OFX em puro TypeScript (sem dependências nativas pesadas).
   - Parser CSV com detecção de delimitador (vírgula ou ponto-e-vírgula) e mapeamento de colunas.
4. **Estimativa de Esforço**: **M** (1 a 2 dias).

#### ⚙️ Viabilidade Técnica
- **Módulos Expo**: `expo-document-picker` e `expo-file-system`.
- **SQLite**: `INSERT OR IGNORE` baseado no `import_hash`.
- **Local-first**: ✅ 100% offline, zero tráfego de dados sensíveis na nuvem.

#### 🚀 Quick Start
1. Instalar `npx expo install expo-document-picker expo-file-system`.
2. Criar utilitário `src/utils/ofxParser.ts` para converter blocos `<STMTTRN>` em objetos `Transaction`.
3. Criar a tela `src/app/import.tsx` com o fluxo: Selecionar Arquivo ➔ Preview & Conciliação ➔ Confirmar Inserção.

---

### 🧠 Feature 2: Auto-Categorização Inteligente com Regras Locais de Aprendizado

#### 💡 Conceito
O app aprende com o comportamento do próprio usuário. Ao digitar o título de uma compra (ex: "iFood", "Uber", "Posto Ipiranga", "SmartFit"), o sistema sugere instantaneamente ou preenche automaticamente a categoria, subcategoria e forma de pagamento mais prováveis com base nas últimas decisões do usuário.

#### 📊 Impacto
- **Valor ao Usuário**: Reduz a quantidade de toques necessários para lançar um gasto de 5 toques para apenas 2 toques.
- **Engajamento**: Torna o ato de lançar gastos extremamente fluido e gratificante.
- **Diferenciação**: Enquanto outros apps tentam conectar IAs na nuvem que falham com comércios locais brasileiros ("Padaria do Seu Zé"), o mecanismo baseado em histórico local aprende nomes específicos do dia a dia do usuário com precisão cirúrgica.

#### 🏗️ Estrutura de Implementação
1. **Banco de Dados**:
   - Tabela `category_rules`:
     ```sql
     CREATE TABLE IF NOT EXISTS category_rules (
       id TEXT PRIMARY KEY,
       pattern TEXT NOT NULL UNIQUE, -- ex: "ifood", "uber", "posto"
       category_id TEXT NOT NULL,
       subcategory TEXT,
       payment_method_id TEXT,
       match_count INTEGER NOT NULL DEFAULT 1,
       last_used_at INTEGER NOT NULL
     );
     CREATE INDEX idx_rules_pattern ON category_rules(pattern);
     ```
2. **Componentes**:
   - Badge de "Sugestão inteligente" no formulário de inserção (`src/app/(tabs)/index.tsx`).
   - Opção em Ajustes para ver e gerenciar regras de auto-categorização salvas.
3. **Lógica de Negócio**:
   - Ao salvar uma transação com título "iFood Lanches", extrai termos-chave e faz `upsert` na tabela de regras.
   - Ao digitar no campo título, faz busca `WHERE pattern LIKE ?` e sugere categoria com 1 toque.
4. **Estimativa de Esforço**: **S** (4 a 6 horas).

#### ⚙️ Viabilidade Técnica
- **Módulos Expo**: Nenhum módulo adicional necessário.
- **SQLite**: Busca por prefixo instantânea (< 1ms).
- **Local-first**: ✅ 100% local e privado.

#### 🚀 Quick Start
1. Criar migration `src/db/migrations/v3_category_rules.ts`.
2. Criar `CategoryRulesRepository.ts` com métodos `matchTitle(db, title)` e `learnFromTransaction(db, tx)`.
3. Integrar hook de sugestão automática no formulário de lançamento rápido.

---

### 🏷️ Feature 3: Sistema de Tags & Eventos Transversais (`#Viagem`, `#Reforma`, `#Casamento`)

#### 💡 Conceito
Categorias agrupam **o que** foi comprado (Alimentação, Transporte, Hospedagem). Tags agrupam **o propósito ou evento** do gasto. Com tags, o usuário pode marcar `#Carnaval2026`, `#ReformaCozinha` ou `#TrabalhoReembolsavel` em transações de diferentes categorias e consultar o custo total daquele projeto em um relatório dedicado.

#### 📊 Impacto
- **Valor ao Usuário**: Resolve uma das maiores frustrações em controle financeiro: "Quanto realmente me custou a viagem para Gramado?" (envolvendo passagens, restaurantes, passeios e compras em um só lugar).
- **Engajamento**: Estimula o planejamento e acompanhamento de momentos especiais da vida do usuário.
- **Diferenciação**: Transforma o app de mero "registrador de boletos" em um gestor de projetos e conquistas da vida real.

#### 🏗️ Estrutura de Implementação
1. **Banco de Dados**:
   - Tabela `tags` e tabela relacional `transaction_tags`:
     ```sql
     CREATE TABLE IF NOT EXISTS tags (
       id TEXT PRIMARY KEY,
       name TEXT NOT NULL UNIQUE,
       color TEXT NOT NULL DEFAULT '#6366F1',
       created_at INTEGER NOT NULL
     );
     CREATE TABLE IF NOT EXISTS transaction_tags (
       transaction_id TEXT NOT NULL,
       tag_id TEXT NOT NULL,
       PRIMARY KEY (transaction_id, tag_id),
       FOREIGN KEY (transaction_id) REFERENCES transactions(id) ON DELETE CASCADE,
       FOREIGN KEY (tag_id) REFERENCES tags(id) ON DELETE CASCADE
     );
     CREATE INDEX idx_tx_tags_tag ON transaction_tags(tag_id);
     ```
2. **Componentes**:
   - Seletor de tags tipo chip no modal de lançamento e edição de transação.
   - Filtro de tags na tela de Extrato (`transactions.tsx`).
   - Card analítico de Tags no Dashboard ou tela dedicada de Projetos/Eventos.
3. **Estimativa de Esforço**: **M** (1 a 2 dias).

#### ⚙️ Viabilidade Técnica
- **Módulos Expo**: Nenhum módulo nativo adicional.
- **SQLite**: Junções relacionais padrão com integridade referencial `ON DELETE CASCADE`.
- **Local-first**: ✅ 100% local.

#### 🚀 Quick Start
1. Adicionar tabelas `tags` e `transaction_tags` nas migrações.
2. Criar `TagRepository.ts` com agregação de gastos por tag.
3. Adicionar campo de tags com `#` automático no formulário de nova transação.

---

### 🏆 Feature 4: Gamificação de Poupança (Streaks, Desafios & Conquistas)

#### 💡 Conceito
Aplica princípios de psicologia comportamental e gamificação para transformar o hábito de economizar em uma experiência recompensadora. O app calcula "Dias sem Gastos Fora do Orçamento" (*No-Spend Streaks*), emite selos de conquista (*Badges*) e oferece desafios práticos (ex: "Desafio 52 Semanas", "Reserva de Emergência 1k").

#### 📊 Impacto
- **Valor ao Usuário**: Ajuda na formação e manutenção de hábitos financeiros saudáveis através de reforço positivo contínuo.
- **Engajamento**: Multiplica a frequência de abertura do aplicativo (retenção diária / D1, D7 e D30).
- **Diferenciação**: Afasta o app do estigma de finanças ser algo "chato e punitivo", tornando a jornada estimulante.

#### 🏗️ Estrutura de Implementação
1. **Banco de Dados**:
   - Tabela `user_achievements`:
     ```sql
     CREATE TABLE IF NOT EXISTS user_achievements (
       id TEXT PRIMARY KEY,
       badge_key TEXT NOT NULL UNIQUE, -- 'first_goal', 'streak_7_days', 'under_budget_month'
       title TEXT NOT NULL,
       description TEXT NOT NULL,
       icon TEXT NOT NULL,
       unlocked_at INTEGER,
       progress INTEGER NOT NULL DEFAULT 0,
       target INTEGER NOT NULL DEFAULT 100
     );
     ```
2. **Componentes**:
   - Widget de Streak no Dashboard (ex: 🔥 "5 dias consecutivos dentro do orçamento").
   - Modal de celebração com animação sutil (`react-native-reanimated`) ao desbloquear um marco.
   - Seção de Conquistas dentro da aba de Metas ou Ajustes.
3. **Estimativa de Esforço**: **S/M** (1 dia).

#### ⚙️ Viabilidade Técnica
- **Módulos Expo**: Utiliza `expo-haptics` para feedback tátil comemorativo e `react-native-reanimated` (já instalados).
- **Local-first**: ✅ Cálculos de streak e conquistas executados puramente em SQLite local.

#### 🚀 Quick Start
1. Definir lista inicial de 8 conquistas clássicas (ex: Primeiro Lançamento, Primeira Meta Criada, 1 Mês Concluído no Azul, 7 Dias de Streak).
2. Criar `AchievementsRepository.ts` e rotina de validação pós-lançamento de transação.
3. Exibir banner de streak ativo no topo da tela inicial.

---

### 📅 Feature 5: Calendário Financeiro & Previsão de Fluxo de Caixa Futuro (30/60 Dias)

#### 💡 Conceito
Uma visão de calendário interativo mensal e semanal que plota, dia a dia, todas as obrigações e recebimentos programados: faturas de cartão de crédito no dia do vencimento, despesas fixas recorrentes, receitas previstas e saldo bancário estimado para cada dia do mês.

#### 📊 Impacto
- **Valor ao Usuário**: Evita a surpresa de "ficar sem dinheiro antes do dia 20". Permite antecipar gargalos de caixa com até 60 dias de antecedência.
- **Engajamento**: Usuários consultam o calendário frequentemente antes de tomar decisões de compras maiores.
- **Diferenciação**: A imensa maioria dos apps mostra apenas o passado (extrato). Visualizar o fluxo de caixa futuro coloca o usuário no controle proativo do dinheiro.

#### 🏗️ Estrutura de Implementação
1. **Banco de Dados**:
   - Utiliza as tabelas existentes (`fixed_expenses`, `credit_card_invoices`, `transactions`).
   - Query projetiva que projeta datas de vencimento (`due_day`) para os próximos meses.
2. **Componentes**:
   - Tela ou sub-aba `src/app/calendar.tsx` com grade de dias do mês.
   - Indicadores visuais coloridos em cada dia (ponto verde para receita prevista, ponto vermelho para fatura/despesa a vencer).
   - Card inferior com a lista de itens previstos para o dia tocado e saldo acumulado projetado.
3. **Estimativa de Esforço**: **M/L** (2 a 3 dias).

#### ⚙️ Viabilidade Técnica
- **Módulos Expo**: Componentes puros em React Native ou biblioteca leve de calendário.
- **Local-first**: ✅ 100% offline, cálculos projetivos gerados na hora via SQLite.

#### 🚀 Quick Start
1. Criar helper utilitário `src/utils/cashFlowForecast.ts` que mescla despesas fixas ativas com faturas e transações agendadas.
2. Implementar componente de calendário semanal/mensal com navegação fluida.
3. Adicionar atalho rápido de visualização no Dashboard.

---

## 4. Roadmap Recomendado de Implementação

```mermaid
flowchart TD
    Sprint1["Sprint 1 (Imediato - 1 a 2 dias)\nAuto-Categorização Inteligente & Regras"]
    Sprint2["Sprint 2 (Próxima semana - 2 a 3 dias)\nImportador de Extratos Bancários (OFX & CSV)"]
    Sprint3["Sprint 3 (Semana seguinte - 2 dias)\nTags & Projetos Transversais (#Viagem, #Reforma)"]
    Sprint4["Sprint 4 (Evolução contínua)\nGamificação de Poupança & Calendário Financeiro"]

    Sprint1 --> Sprint2
    Sprint2 --> Sprint3
    Sprint3 --> Sprint4
```

### Racional do Roadmap:
1. **Sprint 1 (Auto-Categorização)**: É a funcionalidade de menor esforço e maior retorno imediato. Ela melhora instantaneamente o fluxo de lançamento diário de quem já usa o app.
2. **Sprint 2 (Importador OFX/CSV)**: Constrói sobre o sucesso da Sprint 1: quando o usuário importar 50 transações do banco, o mecanismo de auto-categorização já saberá classificar boa parte delas automaticamente!
3. **Sprint 3 (Tags & Projetos)**: Enriquece as transações importadas e manuais, permitindo visões especializadas de gastos por evento.
4. **Sprint 4 (Gamificação & Calendário de Fluxo de Caixa)**: Consolida a retenção e o planejamento de médio prazo do usuário.
