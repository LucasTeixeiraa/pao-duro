---
name: ux-ui-ergonomics-audit
description: Audita ergonomia mobile, filtros, data/hora, 12 princípios de animação, 8 Leis de UX e micro-interações estilo Emil Kowalski no React Native/Expo.
---

# Skill: Auditoria de UX, UI, Motion e Ergonomia Mobile

Ao auditar ou polir telas do Pão Duro (React Native + Expo + Android OLED), valide todos os critérios abaixo:

## 1. Filtros, Data/Hora e Layout Base
- **Filtros sem rolagem excessiva:** Evite barras horizontais longas exigindo múltiplos arrastes. Prefira quebra de linha limpa ou bottom sheet de filtros, mantendo apenas os filtros de alta frequência visíveis.
- **Fluidez de Data e Hora:** Valide o botão `"Agora"`, digitação direta (`DD/MM/AAAA`, `HH:mm`), grade de anos sem rolagem excessiva e sincronia entre modos.
- **Legibilidade OLED:** Contraste adequado, alinhamento tabular de valores (`fontVariant: ['tabular-nums']`), sem truncamento indevido de nomes ou percentuais.

## 2. 8 Leis de UX Aplicadas ao Mobile
1. **Lei de Fitts & Alvos de Toque:** Botões e ações primárias devem ter área mínima de `48x48dp` e ficar acessíveis na zona do polegar, nunca cobertos pelo teclado ou pela barra de gestos do Android (`useSafeAreaInsets`).
2. **Lei de Hick:** Reduza escolhas simultâneas em telas de entrada rápida (`Lançar` e `ModalSheet`).
3. **Lei de Miller:** Agrupe métricas financeiras em blocos legíveis (máximo 5–7 itens por grupo/legenda).
4. **Limite de Doherty (`< 400ms`):** Toda ação deve dar resposta visual imediata (skeleton, estado pressionado ou atualização otimista); nunca deixe a tela "congelada" ou piscando `R$ 0,00`.
5. **Lei de Postel:** Seja tolerante no que o usuário digita (valores, datas, busca sem acento) e estrito na consistência contábil gravada no SQLite.
6. **Lei de Jakob:** Respeite padrões mentais familiares de apps financeiros Android (swipe, confirmar antes de excluir/desfazer, ícones reconhecíveis).
7. **Frequência de Uso:** Ações diárias (`Lançar`, `Favoritos`, `Repetir último`) em 1 toque; ações raras (excluir conta, mesclar categoria) protegidas dentro de submenus.
8. **Prevenção de Erro:** Ações destrutivas ou valores críticos (como aporte/retirada) nunca devem vir pré-armados para disparo acidental.

## 3. Motion & Micro-interações (12 Princípios + Estilo Emil Kowalski)
- **Snappy Timing:** Transições de UI devem durar entre `150ms` e `300ms` — rápidas e responsivas, jamais lentas ou teatrais.
- **Slow In, Slow Out (Easing Natural):** Use curvas `ease-out` para elementos que entram (`ModalSheet`, toasts, avisos) e `ease-in` para os que saem. Evite animações lineares.
- **Anticipation & Feedback Tátil:** Aplique redução sutil de escala (`scale: 0.97`) no `onPressIn` combinada com `expo-haptics` leve em ações importantes (salvar, transferir, quitar).
- **Staging & Continuidade Espacial:** O movimento deve guiar o foco para o novo estado (ex.: teclado subindo junto com o `ModalSheet`, retorno suave do scroll ao fechar teclado sem "pulos" secos).
- **Follow Through & Exaggerated Feedback (com sobriedade):** Confirmações de sucesso/alerta (ex.: aviso amarelo de saldo negativo ou quitação do mês) devem aparecer com transição limpa e feedback claro sem poluir a tela.
- **Disciplina de Motion (Kowalski):** Só anime quando a animação explicar espacialidade, continuidade ou feedback. Se atrasar o fluxo diário de lançar um gasto, remova ou encurte.

## 4. Critérios do app (aprendidos nas auditorias)
- **Escolher é uma etapa, não uma janela:** categoria e subcategoria no mesmo passo, com as mais usadas primeiro e busca. Uma lista longa ocupa a folha inteira (`tall`), nunca um painel pequeno sobre outro.
- **Uma folha por vez:** a folha troca de conteúdo (`onBack`) em vez de abrir outra por cima.
- **Só o dia importa?** Use `<DateTimePickerModal dateOnly>`: ninguém escolhe a hora de uma viagem.
- **Preencher, não perguntar:** o que dá para deduzir (conta da forma de pagamento, viagem das datas) já vem pronto, com a origem visível e um jeito de trocar só naquela vez.
- **Um lugar para cada coisa:** ferramenta em Ajustes, resultado no Início ou no Planejar. Antes de criar uma entrada nova, procure a que já existe.
- **Cartão do Início só com motivo:** aparece quando há algo a fazer ou decidir e some depois.
- **Frase com o número:** "Restam R$ 640" em vez de um gráfico com legenda. O gráfico entra para comparar.
- **Três modos:** confira a tela só com você, dividindo e com uma renda só, inclusive no celular de quem não tem a renda.
- **Vazio ensina:** app recém-instalado, sem casal, sem lançamento e com valores ocultos são quatro estados a olhar.
- **Nome da outra pessoa:** `usePartnerName`, nunca "parceiro(a)".
