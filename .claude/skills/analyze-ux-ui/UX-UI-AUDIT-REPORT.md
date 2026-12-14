# UX/UI Audit Report — BudgetControl
> Generated on: 2026-11-06 · Focus: Usability, Information Architecture & Design System

---

## 1. Executive Summary

O **BudgetControl** apresenta uma maturidade de UX surpreendente para um aplicativo local-first:
- Entrada de valores fluida no estilo bancário (centavos sequenciais sem flickers);
- Modo privacidade instantâneo com um toque;
- Feedback tátil (`expo-haptics`) nas ações-chave;
- Listas fluidas com `@shopify/flash-list`;
- Identidade visual dark theme consistente (paleta índigo/ardósia).

Entretanto, foram identificados **pontos críticos de fricção** que afetam a retenção e escalabilidade da interface:
1. **Sobrecarga na Barra de Navegação (6 Tabs):** Excede a recomendação de design móvel (3 a 5 abas), deixando os botões comprimidos em telas menores.
2. **Monolitos de Código nas Telas:** Telas de até 1.430 linhas que recriam modais e formulários inline em vez de reutilizar os componentes do Design System.
3. **Subutilização do Design System:** Os componentes em `src/components/ui/` (`Button`, `Card`, `Badge`) quase não são usados pelas telas principais, que usam `TouchableOpacity` com estilos duplicados.
4. **Cálculo Cumulativo de Faturas no Cartão:** A tela de cartões soma todas as compras históricas sem recorte de ciclo de faturamento.
5. **Gaps Críticos de Acessibilidade:** Apenas 15 atributos de acessibilidade em todo o projeto.

---

## 2. Screen-by-Screen Analysis

---

### 2.1 Tab 1: Lançar (`src/app/(tabs)/index.tsx`)
*A tela de inserção rápida de receitas, despesas e despesas fixas.*

- **O que faz muito bem:**
  - O sistema de digitação numérica sequencial (`cents / 100`) com cursor pulsante customizado elimina bugs comuns de input monetário no Android.
  - Seleciona automaticamente categoria padrão, subcategoria favorita e método de pagamento favorito, permitindo salvar com apenas **2 toques + dígitos**.
  - O seletor superior (Despesas / Receitas / Fixas) adapta cores temáticas dinamicamente.
  - Toast de confirmação visual e vibração háptica de sucesso.

- **Problemas identificados:**
  - 🟡 **Input não auto-focado:** Ao abrir o app, o teclado não sobe sozinho; o usuário precisa tocar na caixa de valor para abrir o teclado.
  - 🟡 **Carrossel horizontal de categorias longo:** Em usuários com 10+ categorias, exige muito arrasto lateral. Falta visão em grade.
  - 🟡 **Formulário de Despesa Fixa estica a tela:** Adiciona dezenas de chips de recorrência e duração que poluem o fluxo de lançamento rápido.
  - 🟢 **Sem dispensa de teclado:** Clicar fora dos inputs não fecha o teclado virtual (falta `TouchableWithoutFeedback onPress={Keyboard.dismiss}`).
  - 🔴 **Arquivo de 1.430 linhas:** Dificulta manutenção e desacelera re-renders.

- **Recomendações:**
  1. Adicionar `autoFocus` opcional ou focar o `hiddenInputRef` no evento de foco da aba via `useFocusEffect`.
  2. Implementar modal/drawer ou grid colapsável para seleção de categoria quando houver mais de 6 itens.
  3. Extrair a seção `fixedExpenseConfigCard` para um componente modular separado (`src/components/forms/FixedExpenseFormFields.tsx`).
  4. Envolver o container com `Keyboard.dismiss`.

---

### 2.2 Tab 2: Dashboard (`src/app/(tabs)/dashboard.tsx`)
*Visão geral, saldo do mês, projeções, tetos e gráficos.*

- **O que faz muito bem:**
  - Projeção de fim de mês considerando despesas fixas a vencer (diferencial competitivo frente a outros apps).
  - Comparativo inteligente mês a mês com porcentagem e feedback contextual.
  - Barras de progresso com alerta visual quando o teto de gastos atinge 75% e 100%.
  - Seletor de mês centralizado (`<MonthSelector>`) com sincronização global.

- **Problemas identificados:**
  - 🟡 **Sobrecarga Cognitiva (6 cards verticais antes da lista):** O usuário precisa rolar muito para ver os gráficos e últimos lançamentos.
  - 🟡 **Duplicação de Componentes:** O card de saldo é codificado inline em vez de reutilizar `src/components/BalanceCard.tsx`.
  - 🟢 **Exportação de PDF sem preview:** O botão exporta e aciona o share sheet diretamente, sem confirmação prévia dos dados incluídos.
  - 🟢 **Falta Pull-to-Refresh:** Se houver sincronização ou recálculo, o usuário não tem o gesto natural de puxar para atualizar.

- **Recomendações:**
  1. Consolidar os cards de métricas (Saldo + Projeção + Comparativo) em um carrossel horizontal de topo ou card dobrável.
  2. Substituir o bloco inline de saldo pelo componente oficial `BalanceCard`.
  3. Adicionar `RefreshControl` no ScrollView.

---

### 2.3 Tab 3: Cartões (`src/app/(tabs)/cards.tsx`)
*Gerenciamento de cartões de crédito, limites e faturas.*

- **O que faz muito bem:**
  - Mockup visual do cartão físico (cor, chip, marca, final do número mascarado) traz alto apelo estético.
  - Banner "Controle Anti-Ilusão Financeira" educa o usuário sobre o abatimento imediato no saldo.
  - Barra de limite consumido com cores semafóricas (verde, amarelo, vermelho).
  - Suporte a pagamento antecipado/parcial no meio do ciclo.

- **Problemas identificados:**
  - 🔴 **Bug de Escopo da Fatura:** O cálculo de gastos (`cardInvoiceInfo.totalSpent`) soma todas as despesas daquele cartão em **todo o histórico**, e não do ciclo de fatura atual!
  - 🟡 **Dois Modais Completos inline (957 linhas):** "Novo Cartão" e "Pagar Fatura" estão inteiros dentro do mesmo arquivo.
  - 🟢 **Seleção de Cor por Círculos Simples:** Usuários daltônicos ou com baixa visão têm dificuldade em diferenciar tonalidades sem nomes textuais.

- **Recomendações:**
  1. **[Crítico]** Filtrar transações pelo período do ciclo atual da fatura (`periodStart` e `periodEnd`).
  2. Extrair `AddCreditCardModal` e `PayInvoiceModal` para componentes independentes.
  3. Adicionar histórico resumido das últimas faturas fechadas.

---

### 2.4 Tab 4: Metas (`src/app/(tabs)/goals.tsx`)
*Metas de economia (poupança, reserva, sonhos).*

- **O que faz muito bem:**
  - Cálculo estimativo de "tempo restante" em meses baseado no saldo mensal médio do usuário.
  - Ação rápida "Depositar" direto no card da meta.
  - Visualização clara de progresso (% e valor restante).

- **Problemas identificados:**
  - 🟡 **Desconexão com Lançamentos:** Guardar dinheiro na meta não gera uma transação no extrato nem abate do saldo disponível, gerando divergência mental entre "saldo no banco" e "dinheiro guardado".
  - 🟡 **Dois Modais inline (864 linhas):** `AddGoalModal` e `DepositModal`.
  - 🟢 **Falta de Celebração:** Ao atingir 100%, apenas exibe um texto; falta feedback comemorativo (micro-interação animada ou haptic especial).

- **Recomendações:**
  1. Oferecer checkbox no modal de depósito: *"Registrar como despesa/transferência no saldo do mês"*.
  2. Adicionar animação de confetes ou celebração visual com `react-native-reanimated`.
  3. Extrair os modais para a pasta `src/components/goals/`.

---

### 2.5 Tab 5: Histórico (`src/app/(tabs)/transactions.tsx`)
*Extrato completo e filtragem avançada.*

- **O que faz muito bem:**
  - Excelente desempenho com `@shopify/flash-list` e `estimatedItemSize`.
  - Filtro contextual inteligente: chips de categoria só mostram categorias da classificação selecionada (ex: se selecionou "Receitas", não mostra categorias de "Despesas").
  - Busca instantânea multi-critério (título, categoria, subcategoria e data).
  - Totalizador líquido que recalcula conforme os filtros ativos.

- **Problemas identificados:**
  - 🟡 **Lista Plana sem Agrupamento por Dia:** Todas as transações aparecem numa lista contínua sem divisórias visuais de data ("Hoje", "Ontem", "12/Out").
  - 🟡 **Falta Gesto de Deslizar (Swipe):** Para excluir ou editar é obrigatório tocar e abrir o modal completo.
  - 🟢 **Sem Exportação CSV:** Extratos bancários costumam oferecer exportação em planilha.

- **Recomendações:**
  1. Agrupar itens por data no FlashList usando seções ou cabeçalhos visuais de dia.
  2. Adicionar `Swipeable` (`react-native-gesture-handler`) para exclusão rápida com confirmação háptica.

---

### 2.6 Tab 6: Ajustes (`src/app/(tabs)/settings.tsx`)
*Configurações gerais, backup, notificações e categorias.*

- **O que faz muito bem:**
  - Agrupamento visual claro em cards com borda e ícones coloridos.
  - Confirmações de segurança robustas antes de redefinir dados.
  - Suporte completo a backup/restauração JSON offline.

- **Problemas identificados:**
  - 🟡 **Card de Perfil Estático:** Nome, email e badge "PRO" estão chumbados sem possibilidade de edição.
  - 🔴 **6ª Aba no Bottom Bar:** O padrão de UX para apps mobile recomenda no máximo 5 abas. Ter 6 abas reduz a área de toque para menos de 48dp em telas de 360-390px.

- **Recomendações:**
  1. Transformar as configurações em um ícone de engrenagem no cabeçalho do Dashboard ou Lançar, liberando a barra inferior para **5 abas** (ou 4 abas + botão central de destaque).
  2. Permitir configurar o nome do perfil via `app_settings` no SQLite.

---

## 3. Cross-Cutting Concerns

### 3.1 Arquitetura de Informação & Barra de Navegação

A arquitetura atual possui **6 abas**:

```
[ Lançar ]  [ Dashboard ]  [ Cartões ]  [ Metas ]  [ Histórico ]  [ Ajustes ]
```

#### Proposta de Otimização da Barra Inferior (5 Abas com Destaque Central):

```
┌─────────────┬─────────────┬─────────────┬─────────────┬─────────────┐
│  Dashboard  │  Histórico  │   LANÇAR    │   Cartões   │    Metas    │
│  (Início)   │  (Extrato)  │ (Botão FAB) │  (Faturas)  │  (Sonhos)   │
└─────────────┴─────────────┴─────────────┴─────────────┴─────────────┘
                                  ▲
                         Engrenagem de Ajustes
                       no topo direito do Dashboard
```

**Vantagens:**
1. Respeita os limites de ergonomia do polegar (Fitts's Law).
2. O botão central de ação rápida "Lançar" ganha destaque visual como botão de ação primária (FAB elevado).
3. Ajustes ficam acessíveis sem ocupar espaço nobre na barra de navegação.

---

### 3.2 Interaction Cost (Contagem de Toques)

| Ação | Toques Atuais | Toques Ideais | Diagnóstico |
|---|:---:|:---:|---|
| **Registrar despesa padrão** | 2 toques + dígitos | 1 toque + dígitos | ⭐ Excelente. Focando o input automaticamente, vira 1 toque + salvar. |
| **Registrar receita** | 3 toques + dígitos | 2 toques + dígitos | Bom. 1 toque na aba "Receitas" + dígitos + salvar. |
| **Alternar modo privacidade** | 1 toque | 1 toque | ⭐ Perfeito. Acessível em qualquer tela. |
| **Filtrar histórico por categoria** | 2 toques | 2 toques | ⭐ Excelente. Filtro tipo → categoria. |
| **Pagar fatura de cartão** | 3 toques | 2 toques | Cartões → Pagar → Confirmar. Bom. |
| **Depositar em meta** | 3 toques | 2 toques | Metas → Depositar → Confirmar. Bom. |
| **Editar transação** | 3 toques | 2 toques (swipe) | Histórico → Toque no item → Editar → Salvar. |
| **Gerar relatório PDF** | 2 toques | 2 toques | Dashboard/Ajustes → Ícone PDF. Rápido. |

---

### 3.3 Saúde do Design System & Reuso

| Componente UI | Localização | Status de Reuso nas Telas |
|---|---|---|
| `<Button>` | `src/components/ui/Button.tsx` | ⚠️ **Quase não utilizado.** Telas usam `TouchableOpacity` com estilos próprios. |
| `<Card>` | `src/components/ui/Card.tsx` | ⚠️ **Não utilizado.** Telas criam `<View style={styles.card}>` repetidas vezes. |
| `<Badge>` | `src/components/ui/Badge.tsx` | ⚠️ Subutilizado. Badges inline em `TransactionItem` e `Dashboard`. |
| `<ProgressBar>` | `src/components/ui/ProgressBar.tsx` | ⚠️ Telas de Cartões e Metas recriam suas próprias barras inline. |
| `<Input>` | *Inexistente* | ❌ Falta um componente padrão de Text Input com ícone e validação. |
| `<ModalSheet>` | *Inexistente* | ❌ Cada tela recria seu próprio `<Modal>` + backdrop + bottom sheet. |

---

## 4. Recomendações Priorizadas

| # | Recomendação | Impacto | Esforço | Onde Aplicar |
|:---:|---|:---:|:---:|---|
| **1** | **Corrigir cálculo de faturas no cartão** (filtrar pelo ciclo ativo de faturamento) | 🔴 Alto | 🟢 Baixo | `src/app/(tabs)/cards.tsx` |
| **2** | **Reduzir a barra de navegação para 5 abas** (mover Ajustes para o topo do Dashboard e destacar o Lançar como botão central) | 🔴 Alto | 🟡 Médio | `src/app/(tabs)/_layout.tsx` |
| **3** | **Auto-focar o teclado ao entrar na tela de Lançamento** | 🟡 Médio | 🟢 Baixo | `src/app/(tabs)/index.tsx` |
| **4** | **Criar o componente `ModalSheet` reutilizável** e extrair os modais gigantes de `cards.tsx`, `goals.tsx` e `index.tsx` | 🔴 Alto | 🟡 Médio | `src/components/ui/` e telas |
| **5** | **Agrupar histórico de transações por data** com cabeçalhos ("Hoje", "Ontem", etc.) | 🟡 Médio | 🟡 Médio | `src/app/(tabs)/transactions.tsx` |
| **6** | **Adicionar gesto de Swipe para excluir/editar** transações no extrato | 🟡 Médio | 🟡 Médio | `src/components/TransactionItem.tsx` |
| **7** | **Adicionar suporte a `hitSlop` e `accessibilityLabel`** em todos os botões de ação e ícones | 🟡 Médio | 🟢 Baixo | Todo o app |
| **8** | **Opção de debitar depósito de meta do saldo disponível** | 🟡 Médio | 🟢 Baixo | `src/app/(tabs)/goals.tsx` |
| **9** | **Adicionar Pull-to-Refresh** no Dashboard e Histórico | 🟢 Baixo | 🟢 Baixo | `dashboard.tsx`, `transactions.tsx` |
| **10** | **Tornar o card de perfil configurável** em vez de dados estáticos mockados | 🟢 Baixo | 🟢 Baixo | `src/app/(tabs)/settings.tsx` |

---

## 5. Finance App UX Best Practices Checklist

- [x] **Saldo/patrimônio visível em menos de 1 segundo ao abrir o app:** Sim (resumo rápido no topo de Lançar e card principal no Dashboard).
- [x] **Inserir transação em ≤ 3 toques + valor:** Sim (2 toques com os defaults inteligentes).
- [x] **Categorias com ícones reconhecíveis e cores distintas:** Sim (ícones Material e paleta de cores consistente).
- [ ] **Extrato suporta pull-to-refresh e scroll infinito:** Parcial (possui FlashList de alta performance, mas falta pull-to-refresh).
- [x] **Resumo mensal acessível na tela principal:** Sim (seletor de mês e resumo em tempo real).
- [x] **Ações destrutivas com confirmação:** Sim (alertas de confirmação em resets e deleções).
- [x] **Formatação numérica localizada (BRL `R$`):** Sim (formatador monetário e de datas brasileiro impecável).
- [x] **Gráficos com legendas claras:** Sim (gráfico de pizza e barras de progresso com porcentagens).
- [ ] **Ícones da tab bar com labels e acessibilidade completos:** Parcial (possuem títulos visíveis, mas faltam `accessibilityLabel`).
- [x] **Feedback tátil (haptics) em ações importantes:** Sim (`Haptics.notificationAsync` e `Haptics.impactAsync`).
