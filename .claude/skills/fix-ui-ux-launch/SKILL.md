---
name: fix-ui-ux-launch
description: Corrige o bug de reabertura do teclado numérico no campo de valor, fixa o botão de salvar no rodapé (Sticky Footer), adiciona botão Agora e digitação/seleção rápida de Ano/Mês no DateTimePickerModal e trunca porcentagens em 2 casas decimais.
---

# Skill: Correções Críticas de UI/UX e Fluxo de Lançamento

## Contexto Arquitetural Estrito
- **Stack:** Expo SDK ~58.0.23, React 19.3.0, React Native 0.88.1, Expo Router ~58.0.30, TypeScript ~6.0.3 (`@/*` -> `./src/*`).
- **Arquivos Alvo Exatos:**
  - `src/app/(tabs)/index.tsx` (Tela Central de Lançamento)
  - `src/components/DateTimePickerModal.tsx` (Modal de Data e Hora)
  - `src/utils/formatters.ts` (Formatadores globais BRL, Datas e Porcentagens)
  - `src/app/(tabs)/dashboard.tsx`, `src/app/(tabs)/cards.tsx`, `src/app/(tabs)/goals.tsx`
  - `src/components/FinancialHealthCard.tsx`, `src/components/CategoryPieChart.tsx`, `src/components/PaymentMethodsBreakdown.tsx`

## Termos Proibitivos (Guardrails Anti-Alucinação)
1. **PROIBIDO** instalar bibliotecas externas nativas de calendário incompatíveis com o Expo SDK 58 ou que exijam `expo prebuild` desnecessário; evolua o componente existente `src/components/DateTimePickerModal.tsx`.
2. **PROIBIDO** remover ou ocultar o seletor de Categoria (`category_id`) e Subcategoria (`subcategory`) quando o usuário selecionar um Cartão de Crédito em `src/app/(tabs)/index.tsx`. Todo gasto de cartão de crédito DEVE permitir informar sua categoria (ex: Alimentação, Transporte, Saúde) normalmente.
3. **PROIBIDO** deixar o botão de efetivar lançamento dentro do `ScrollView` principal em `src/app/(tabs)/index.tsx`.
4. **PROIBIDO** exibir porcentagens usando `.toString()` direto sobre números float ou sem truncamento em 2 casas decimais.
5. **PROIBIDO** usar `setTimeout` arbitrário (>300ms) para forçar abertura de teclado; utilize o ciclo de foco controlado com `blur()` + `requestAnimationFrame`.

## Atividades Estruturadas de Implementação

### 1. Correção Definitiva do Teclado Numérico no Campo de Valor (`src/app/(tabs)/index.tsx`)
- **Problema:** Ao concluir um lançamento e tocar novamente no `TextInput` de valor (cents input), o teclado numérico do Android não abre porque o componente manteve `isFocused = true` internamente após `Keyboard.dismiss()`.
- **Execução:**
  1. Crie/utilize `const amountInputRef = useRef<TextInput>(null)`.
  2. Na função de conclusão do lançamento (`handleSubmit` / `resetForm`), execute obrigatoriamente:
     ```ts
     amountInputRef.current?.blur();
     Keyboard.dismiss();
     ```
  3. Envolva o `TextInput` de valor em um `Pressable` com `onPress` explícito:
     ```ts
     const handleAmountPress = () => {
       if (amountInputRef.current) {
         if (amountInputRef.current.isFocused()) {
           amountInputRef.current.blur();
           requestAnimationFrame(() => {
             amountInputRef.current?.focus();
           });
         } else {
           amountInputRef.current.focus();
         }
       }
     };
     ```
  4. Adicione um listener `Keyboard.addListener('keyboardDidHide', ...)` opcional na tela `index.tsx` para garantir que, se o usuário fechar o teclado pelo botão voltar do Android, o `amountInputRef.current?.blur()` seja sincronizado.

### 2. Botão de Efetivar Lançamento Sempre Visível — Sticky Footer (`src/app/(tabs)/index.tsx`)
- **Execução:**
  1. Estruture `src/app/(tabs)/index.tsx` com um container flexível (`flex: 1`), mantendo os campos do formulário dentro do `ScrollView` com `keyboardShouldPersistTaps="handled"` e `contentContainerStyle={{ paddingBottom: 120 }}`.
  2. Posicione uma barra fixa no rodapé (`Sticky Footer`) fora do `ScrollView`, logo acima da barra de abas/teclado, com fundo `colors.surface` / `colors.background`, borda superior sutil e botão de ação primário (`ui/Button`).
  3. O texto do botão deve refletir dinamicamente o estado atual (ex: `"Efetivar Despesa • R$ 45,90"`, `"Efetivar Receita • R$ 2.000,00"` ou `"Confirmar Transferência • R$ 200,00"`), permitindo salvar a qualquer momento sem rolar a página.

### 3. Evolução do `src/components/DateTimePickerModal.tsx` e Botão de Horário Atual
- **Execução:**
  1. **Botão "Agora" na Tela de Lançamento e no Modal:** Ao lado do seletor de data/hora em `index.tsx` (e dentro do `DateTimePickerModal`), adicione um chip/botão rápido `"⏱️ Agora"` que atualiza o estado para `new Date()` (data e hora exatas do clique) com feedback tátil via `expo-haptics`.
  2. **Modo de Digitação Direta com Máscara:** No topo do `DateTimePickerModal`, adicione um botão de alternância `"⌨️ Digitar Data"` que exibe dois inputs mascarados: Data (`DD/MM/AAAA`) e Hora (`HH:mm`), validando anos bissextos, meses (01-12) e dias (01-31) em tempo real.
  3. **Seletor Rápido de Ano e Mês (Jump Picker):** Torne o título do mês/ano no cabeçalho do calendário clicável. Ao tocar nele, substitua temporariamente o grid de dias por um seletor rápido de **Anos** (ex: 2018 a 2030 em lista/grid) e **Meses** (Jan a Dez), permitindo saltar para qualquer data antiga em 2 toques sem clicar em `<` dezenas de vezes.

### 4. Padronização de Porcentagens em 2 Casas Decimais (`src/utils/formatters.ts`)
- **Execução:**
  1. Implemente e exporte em `src/utils/formatters.ts`:
     ```ts
     export function formatPercentage(value: number, maxDecimals: number = 2): string {
       if (!Number.isFinite(value) || Number.isNaN(value)) return '0%';
       const rounded = Number(Math.round(Number(value + 'e' + maxDecimals)) + 'e-' + maxDecimals);
       return `${rounded.toLocaleString('pt-BR', {
         minimumFractionDigits: 0,
         maximumFractionDigits: maxDecimals,
       })}%`;
     }
     ```
  2. Substitua todas as interpolações manuais de `%` (`toFixed`, cálculos brutos de progresso de metas, diagnóstico financeiro, fatias de pizza e rateio) por `formatPercentage(valor, 2)`.
