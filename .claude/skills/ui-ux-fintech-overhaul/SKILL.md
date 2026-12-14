---
name: ui-ux-fintech-overhaul
description: Implementa o ConfirmActionModal universal para todas as exclusões, botões ? de ajuda contextual (InfoHelpButton) e a reformulação visual e de gestos (Swipe, Bento Grid, Progressive Disclosure).
---

# Skill 4: Reformulação Visual Fintech Top-Tier, Gestos, Confirmação Universal e Botões ?

## Regras Determinísticas para o Gemini 3.8 Flash (Zero Alucinação)
1. **PROIBIDO** executar qualquer exclusão no app sem antes abrir o `ConfirmActionModal`.
2. **PROIBIDO** usar `Alert.alert` nativo simples onde o `ConfirmActionModal` puder exibir detalhes claros do impacto da exclusão.
3. **PROIBIDO** instalar novas bibliotecas de animação; utilize `react-native-reanimated` e `react-native-gesture-handler` já presentes.
