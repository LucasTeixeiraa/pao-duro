---
name: android-widgets
description: Cria, muda ou corrige os widgets da tela inicial do Android (modules/home-widgets, em Kotlin com RemoteViews). Use para widget novo, tamanho e responsividade, fundo e configuração, texto cortado, atualização que não chega ou teste no launcher.
---

# Widgets da tela inicial

## Como funciona aqui

```
useWidgetSync ──► buildWidgetSnapshot ──► updateWidgets ──► WidgetStore ──► PaoDuroWidget.draw
 (quando os       (puro, testado: texto    (ponte JS)       (SharedPrefs)   (Kotlin: tamanho,
  dados mudam)     pronto de 14 dias)                                        cores, toque)
```

- **O JS decide o que está escrito; o Kotlin decide como cabe.** O widget é desenhado com o app fechado, sem JS. Dinheiro, datas e regras ficam em `src/domain/widgets/widgetSnapshot.ts`, com teste.
- O bloco `days` tem um retrato por dia: é o que faz "Vence amanhã" virar "Vence hoje" sem abrir o app. O bloco `always` guarda o que não depende do dia.
- **Privacidade:** com "Ocultar valores" no app, os números nem saem do JS (`privacy: true`). O "Esconder valores" de um widget só é uma máscara no Kotlin (`scope.money`), com o olho para ver por 8 segundos.

| Arquivo (`modules/home-widgets/android/.../homewidgets/`) | Papel |
|---|---|
| `PaoDuroWidget.kt` | base: moldura, atualização, olho, registro dos tipos (`KINDS`) e `WidgetScope` |
| `WidgetSize.kt` | tamanhos em dp, um desenho por tamanho |
| `WidgetTheme.kt` | fundo, opacidade, contorno e cores de texto |
| `WidgetConfig.kt` | ajuste de cada widget (por `appWidgetId`) e o padrão |
| `WidgetConfigActivity.kt` | tela "Personalizar", com prévia |
| `WidgetContent.kt` | peças prontas: `numberContent` (um número, com `stats` ao lado), `listContent` (lista que cresce) e `sectionList` (lista de um bloco do retrato, com total e itens escolhidos) |
| `Widgets.kt`, `LaunchWidget.kt` | os widgets |

## Criar um widget

1. **Teste primeiro**, em `widgetSnapshot.test.ts`: o texto de cada estado (normal, vazio, mês novo) e "com valores ocultos, nenhum número sai do app".
2. Monte o bloco em `widgetBlocks.ts`, inclua em `days` (muda com o dia) ou `always` e passe o dado em `useWidgetSync.ts`. Linha de lista: `id`, `title`, `value`, `caption`, `captionColor`, `dot`, `progress`, `progressColor`, `url`.
3. Classe em `Widgets.kt`: `kind`, `route` e `content`. Comece por `sectionList` (três linhas de código) ou `numberContent`. Ligue o que se aplica: `hasTotal`, `choices`, `mainActions`.
4. Registre em `KINDS`, em `WidgetKind` (`modules/home-widgets/index.ts`) e em `WIDGETS` (`WidgetsSheet.tsx`).
5. Recursos: `xml/pd_widget_<kind>.xml`, `layout/pd_widget_preview_<kind>.xml` e nome e descrição em `pd_widget_strings.xml`.
6. `<receiver>` no `AndroidManifest.xml` do módulo.
7. Confira no emulador em todos os tamanhos (abaixo) e atualize o README.

## Tamanhos

Decida **sempre por dp, nunca por célula**: cada launcher tem a sua grade.

| Pixel, em pé | 1 | 2 | 3 | 4 | 5 |
|---|---|---|---|---|---|
| Largura (dp) | 57 | 130 | 203 | 276 | 349 |
| Altura (dp) | 102 | 220 | 338 | 456 | 574 |

Fórmulas do Google: em pé `(73n − 16) × (118m − 16)`; deitado `(142n − 15) × (66m − 15)`. Deitado, uma linha tem só **51dp** de altura.

- **Android 12+:** `OPTION_APPWIDGET_SIZES` traz os tamanhos exatos, e `RemoteViews(Map<SizeF, RemoteViews>)` manda um desenho para cada um. **Antes disso**, ou se a lista vier vazia, use min/max: em pé é `MIN_WIDTH × MAX_HEIGHT`, deitado é `MAX_WIDTH × MIN_HEIGHT`. `WidgetSize` já faz os dois.
- **Mínimo para virar 1x1:** `minResizeWidth` e `minResizeHeight` de no máximo 56dp e 50dp. Usamos 40dp.
- Tamanho maior precisa **mostrar mais**, não esticar. Se só sobraria vazio, limite com `maxResizeHeight`.
- Altura de linha acompanha a letra: multiplique por `scope.textGrowth` (tamanho escolhido × fonte do sistema).
- Texto que precisa caber: `scope.fit(...)` mede de verdade. O `autoSizeTextType` ignora o tamanho escolhido pela pessoa.

## Fundo e cores

- O fundo é um `ImageView` com forma **branca** pintado por `setColorFilter` e `setImageAlpha`. Assim qualquer cor e opacidade mantêm os cantos arredondados, do Android 7 em diante. `setBackgroundColor` perde os cantos.
- Cantos: `@android:dimen/system_app_widget_background_radius` em `values-v31` (no máximo 28dp) e 22dp antes.
- A raiz usa `@android:id/background`: melhora a animação ao abrir o app e, no transparente, evita que o Android recorte o widget errado.
- Preto é `#000000` de verdade (pixel apagado no AMOLED) e começa sem contorno.
- Nunca use cor fixa num widget: peça a `scope.palette`. Cor que vem do app passa por `palette.accent`, que escurece sobre fundo claro.

## Configuração

- `widgetFeatures="reconfigurable|configuration_optional"`: entra na tela sem perguntar nada; a pessoa ajusta depois, ao segurar o widget (Android 12+) ou em Ajustes › Widgets. O segundo caminho é o que funciona em qualquer launcher.
- A tela devolve `RESULT_CANCELED` até salvar, confere se o id é nosso (ela é `exported`) e desenha o widget ela mesma: o Android não manda a primeira atualização quando há configuração.
- Ajuste novo: campo em `WidgetConfig` (com valor padrão, para os já salvos) e controle em `renderForm`.

## Armadilhas

- `RemoteViews` só aceita as views da lista do Android (`TextView`, `ImageView`, `LinearLayout`, `FrameLayout`, `ProgressBar`, `ListView`…). Nada de `View` pura, `ConstraintLayout` ou view própria: aparece "Não foi possível carregar o widget".
- Só métodos marcados como remotos funcionam em `setInt` e afins. `setColorStateList` exige Android 12.
- `setColorFilter` pinta a forma inteira, inclusive o miolo transparente de um contorno. Contorno usa a cor no próprio drawable e troca de drawable, não de cor.
- `minOf` numa linha de botões: ou todos mostram o texto, ou nenhum. Um com texto e o vizinho só com ícone parece defeito.
- O texto encolhe antes de sumir, e some antes de cortar. Corte com reticências só em nome de conta.
- Linhas dinâmicas: `removeAllViews` + `addView`. Cada linha aceita o próprio `setOnClickPendingIntent`, o que não vale dentro de `ListView`.
- `PendingIntent` sempre `FLAG_IMMUTABLE`; dois botões com a mesma rota e o mesmo `requestCode` viram um só.
- O Android só redesenha sozinho de 30 em 30 minutos, no mínimo (usamos 1 hora). O resto vem do app, que também manda o retrato pendente ao sair (`AppState`).
- "Forçar parada" congela o widget até o app ser aberto.
- **Toque com o app encerrado em segundo plano:** o Android recria a tarefa com o endereço antigo e só depois entrega o novo. O `plugins/withLatestIntent.js` faz valer o novo. Para testar: abra por um link, vá à tela inicial, `adb shell am kill <pacote>` e toque em outro widget.
- Efeito com hora para acabar (o olho): `AlarmManager.set` atrasa **minutos** com o app fechado, e o alarme exato pede permissão. Use `Handler.postDelayed` por menos de 10 segundos, porque depois disso o Android congela o processo, e deixe o alarme de reserva.
- Alvo de toque de 48dp também no widget.

## Testar no emulador

Use um pacote de teste (skill `adb-visual-test`): o widget real tem os dados reais.

```bash
adb shell input keyevent 3                          # tela inicial
adb shell dumpsys appwidget | grep -A12 "<pacote>"  # ids, tamanhos e opções
adb logcat -d | grep -iE "AppWidgetHostView|RemoteViews|InflateException"
```

- Tamanhos: 1x1, 2x1, 2x2, 4x1, 4x2, 4x4. Fundos: preto, cinza, transparente sobre papel de parede claro.
- Letra do sistema no máximo: `adb shell settings put system font_scale 1.3` (volte para 1.0).
- Virada do dia, valores ocultos, sem dados, reiniciar o emulador.

## Por que não `expo-widgets` (revisto em 2026-12)

Roda no Android desde o SDK 58, com Glance, mas a documentação não traz ajuste por widget no Android nem atualização periódica, e o toque no widget inteiro abrindo uma rota não está coberto. Reavalie quando tiver.

## Fontes

- [Layouts flexíveis](https://developer.android.com/develop/ui/views/appwidgets/layouts), [tamanhos](https://developer.android.com/design/ui/mobile/guides/widgets/sizing), [qualidade](https://developer.android.com/docs/quality-guidelines/widget-quality), [cantos e cores](https://developer.android.com/develop/ui/views/appwidgets/enhance), [configuração](https://developer.android.com/develop/ui/compose/glance/configuration), [listas](https://developer.android.com/develop/ui/views/appwidgets/collections)
- [Expo Widgets](https://docs.expo.dev/versions/latest/sdk/widgets/)
- Exemplos abertos de finanças: [Money-Manager](https://github.com/naman29nd/Money-Manager) (1x1 e 4x1 para lançar, claro/escuro/transparente/privado) e [MoneyRecord](https://github.com/SebastianOrtizA/MoneyRecord/pull/51) (conta escolhida por widget, com volta para a padrão se ela sumir)
