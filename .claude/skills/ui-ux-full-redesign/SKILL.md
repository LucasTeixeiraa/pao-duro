---
name: ui-ux-full-redesign
description: Refatoração visual completa do app (telas, cards, layout, design, UX e UI). Use quando o usuário pedir redesign, nova identidade visual ou reformulação de telas.
---

# Redesign completo de UI/UX

Escopo: todas as telas, cards, layout, navegação, tipografia, cores e microinterações. As regras de negócio não mudam (ver `nexo-domain-rules`).

## Processo
1. **Proposta primeiro**: apresentar direção visual (paleta, tipografia, estrutura de navegação, lista de telas) e aguardar aprovação. Nenhuma tela é alterada antes disso.
2. **Fundações**: tokens em `src/theme/` e primitivos em `src/components/ui/`.
3. **Uma tela por vez**, na ordem aprovada; verificar com `wsl-expo-verify` e parar para revisão.

## Regras
- Mobile-first, alvos de toque ≥ 44pt, contraste AA, estados de vazio/carregando/erro em toda tela.
- Zero cor hardcoded: tudo via tokens (inclusive translúcidos).
- Valores monetários com `fontVariant: ['tabular-nums']` e `formatters.ts`.
- Exclusões via `ConfirmActionModal`.
- Animações/gestos só com `react-native-reanimated` e `react-native-gesture-handler`; sem novas libs de animação.
- Telas enxutas: extrair seções, formulários e sheets para `src/components/` (alvo < 400 linhas por arquivo de tela).
- Textos em pt-BR.
- APIs do Expo: conferir docs da SDK 58 antes de usar.
