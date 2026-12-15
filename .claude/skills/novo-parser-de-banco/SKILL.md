---
name: novo-parser-de-banco
description: Ensina a captura de notificações a ler um banco ou carteira novos, ou a corrigir um formato que mudou, a partir dos casos do Gravador de Diagnóstico. Use quando um aviso real não entra na fila, entra errado, ou quando o usuário pedir suporte a outro banco.
---

# Novo parser de banco (captura de notificações)

O parser é núcleo crítico (item 6 do AGENTS.md): **Red → Green → Refactor**, com o texto real primeiro num teste.

## 1. Conseguir o texto real (sem dados pessoais)

1. No aparelho: Ajustes › Notificações do banco › **Gravador de Diagnóstico** ligado.
2. Fazer (ou esperar) a operação no banco. O gravador guarda o pacote, o título e o texto **já mascarados**:
   - todo dígito vira `1`;
   - nomes depois de "de"/"para" ficam só com a inicial (`M**** S****`);
   - e-mails viram `***@***`.
3. "Compartilhar como casos de teste" gera blocos `it(...)` prontos para colar.

Nunca cole no repositório um texto sem máscara, nem o valor ou o nome reais: o repositório é público.

## 2. Teste primeiro (Red)

- Arquivo: `src/domain/notifications/__tests__/parseNotification.test.ts`, num `describe` do banco.
- Cole o caso gerado e ajuste o `toMatchObject` para o que o app **deveria** extrair: `intent`, `modality`, `amountCents`, `merchant`, `lastDigits`.
- Se o caso veio com o comentário "a máscara mudou o resultado", troque os dígitos por valores plausíveis à mão (ex.: `R$ 11,11` → `R$ 52,90`).
- Rode `"$NODE" node_modules/jest/bin/jest.js src/domain/notifications` e veja falhar.

## 3. Onde mexer (Green)

| Situação | Arquivo |
|---|---|
| Pacote Android novo do banco | `INSTITUTION_PACKAGES` e `INSTITUTION_LABELS` em `institutions.ts` (tire o "a confirmar" quando o pacote foi visto no aparelho) |
| Banco novo de verdade | o tipo `Institution` em `types.ts` e a entrada em `parsers/index.ts` |
| Formato comum (compra, Pix, entrada) | `parsers/common.ts` (`parseBank`, `extractMerchant`) |
| Formato próprio (dois saldos, carteira) | um arquivo em `parsers/`, como `swile.ts` e `wallets.ts` |
| Intenção errada (compra × Pix × entrada × transferência própria × fatura) | `classifyIntent.ts` |
| Aviso que deveria ser ignorado (propaganda, código, limite) | `noiseFilter.ts`, com teste de "descartada" |
| Valor | `amount.ts`: sempre centavos inteiros, nunca `parseFloat` |

Regras que não mudam:

- `transferencia_propria` e `pagamento_fatura` sempre pedem revisão: a fila não lança essas sozinha.
- A Carteira (`samsung_wallet`, `google_wallet`) repete a compra do emissor e é fundida em `coalesce.ts`; não crie lançamento duplicado.
- Um pacote novo só entra na allowlist nativa porque `allowedPackages()` lê `INSTITUTION_PACKAGES`: não edite o Kotlin para isso.

## 4. Conferir no emulador (opcional)

Com um build de teste (`__DEV__` ou `EXPO_PUBLIC_NOTIFICATION_SHELL_TEST=1`), o `com.android.shell` entra na allowlist e o prefixo do título escolhe o banco:

```bash
adb -s emulator-5554 shell cmd notification post -S bigtext -t '[nubank] Compra aprovada' teste \
  'Compra de R$ 52,90 APROVADA em PADARIA PAO QUENTE para o cartão com final 1234.'
```

O aviso aparece em Ajustes › Notificações do banco. O fluxo `.maestro/captura-notificacao.yaml` faz isso de ponta a ponta e só tira o aviso da fila: não lance nada num emulador com dados reais.

## 5. Antes de concluir

- `tsc`, `eslint` e `jest` verdes (skill `wsl-expo-verify`).
- Atualize o comentário de topo do teste se o formato foi confirmado num aparelho real.
