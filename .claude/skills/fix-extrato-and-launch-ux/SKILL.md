---
name: fix-extrato-and-launch-ux
description: Corrige o carregamento infinito do Extrato (transactions.tsx), o bug do teclado numérico no valor (index.tsx), fixa o Sticky Footer, evolui o DateTimePickerModal e trunca porcentagens em 2 casas decimais.
---

# Skill 1: Correção do Extrato Infinito e Fluxo de Lançamento Zero-Friction

## Regras Determinísticas para o Gemini 3.8 Flash (Zero Alucinação)
1. **PROIBIDO** colocar funções não-memoizadas ou arrays de transações no array de dependências do `useEffect` que carrega o extrato em `src/app/(tabs)/transactions.tsx`.
2. **PROIBIDO** deixar `isLoading` ou `isFetchingMore` preso em `true`: toda chamada ao SQLite deve ter bloco `try / catch / finally` garantindo `setIsLoading(false)`.
3. **PROIBIDO** ocultar Categoria (`category_id`) e Subcategoria (`subcategory`) ao lançar gastos no Cartão de Crédito em `src/app/(tabs)/index.tsx`.
4. **PROIBIDO** exibir porcentagens com mais de 2 casas decimais em qualquer tela do app.
