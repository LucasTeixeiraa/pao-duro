# Pão Duro

Pão Duro é um app de finanças pessoais, para uso individual ou a dois. Roda no **Android** e, para quem usa iPhone, tablet ou computador, no **navegador**. Ele é **local-first**:

- todos os dados ficam num banco SQLite dentro do aparelho;
- não há servidor, conta nem login obrigatório;
- a nuvem só entra quando você quer, como backup no seu Google Drive ou como sincronização criptografada com a outra pessoa da casa.

Instalado do zero, o app já traz categorias, contas e formas de pagamento genéricas, sem nenhum lançamento. Um primeiro uso guiado, que dá para pular, pergunta quem usa, quais contas você tem e de qual conta sai cada forma de pagamento.

> Vai mexer no código com um assistente de IA (Claude Code, Codex, Cursor, Copilot…)? Peça para ele ler o [`AGENTS.md`](AGENTS.md) primeiro. Ali estão a arquitetura, as regras de domínio e os invariantes que não podem ser quebrados.

---

## Baixar e instalar

| Aparelho | Como usar |
|---|---|
| Android | o APK, abaixo |
| iPhone, iPad, computador | a [versão web](https://lucasteixeiraa.github.io/pao-duro/), que instala e funciona sem internet |

### Android

O APK pronto de cada versão fica em [**Releases**](https://github.com/LucasTeixeiraa/pao-duro/releases/latest). A versão atual é a **v3.1.0**; as anteriores continuam na [lista de versões](https://github.com/LucasTeixeiraa/pao-duro/releases).

1. No celular Android, baixe o `paoduro-v3.1.0.apk`.
2. Na primeira vez, o Android pede para permitir a instalação "de fontes desconhecidas" para o navegador ou para o gerenciador de arquivos. Permita só para esse app.
3. Abra o APK e toque em **Instalar**. Uma versão nova instala por cima e mantém os dados. Antes de mudar o banco, o app guarda uma cópia dele no próprio aparelho (Ajustes › Backup e restauração › Restaurar).

Quer conferir o arquivo antes? O SHA-256 está nas notas da release: `sha256sum paoduro-v3.1.0.apk`.

### iPhone e iPad

1. Abra <https://lucasteixeiraa.github.io/pao-duro/> no **Safari**.
2. Toque em **Compartilhar** (o quadrado com a seta para cima; se ele não aparecer, toque antes nos três pontinhos) e escolha **Adicionar à Tela de Início**.
3. Abra o Pão Duro pelo ícone novo e **comece a usar por lá**. O app instalado guarda os dados separado do Safari, e o Safari pode apagar os dados de um site que fica dias sem uso.

### Computador e outros aparelhos

Abra <https://lucasteixeiraa.github.io/pao-duro/>. No Chrome e no Edge, **Ajustes › Versão web › Instalar o app** põe o Pão Duro numa janela própria. No Safari do Mac, use **Arquivo › Adicionar ao Dock**.

### O que muda na versão web

- **Os dados ficam só naquele navegador.** Não há servidor nem sincronização automática com o celular. Para levar tudo de um aparelho para o outro, use o arquivo de **Ajustes › Backup e restauração**, que vale nos dois.
- **Baixe o backup.** Limpar os dados do navegador apaga o app. O Início avisa quando algo mudou desde o último arquivo: todo dia, toda semana ou nunca, como você escolher.
- **Não existem lá:** Google Drive, avisos do banco, voz, câmera e foto de comprovante, bloqueio com digital, lembretes com o app fechado e widgets.
- **Uma aba por vez,** para proteger os dados.
- **A Dois funciona** entre Android e web: cole o convite e troque os arquivos cifrados por mensagem.

A versão web tem números próprios: veja o [`CHANGELOG-WEB.md`](CHANGELOG-WEB.md).

---

## Conceitos

### Lançamentos e classificações
Cada lançamento tem valor, data, categoria, forma de pagamento e uma **classificação**. É a classificação que diz como ele entra nas contas:

| Classificação | O que é | Conta como gasto? |
|---|---|---|
| Receita | salário, reembolso, venda | não (entrada) |
| Despesa fixa | aluguel, assinatura, plano | sim |
| Despesa variável | mercado, restaurante, transporte | sim |
| Transferência | dinheiro entre contas suas | não |
| Pagamento de fatura | quitação do cartão | não (o gasto já contou na compra) |
| Ajuste de saldo | correção manual de saldo, com sinal | nunca |

Uma categoria nunca é apagada, só **inativada**, para o histórico continuar íntegro.

### Contas, caixinhas e cartões (aba Carteira)
- **De qual conta sai:** cada forma de pagamento pode ter uma conta padrão (Pix sai da corrente, vale sai do vale). No Lançar a conta já vem preenchida e dá para trocar só naquele lançamento.
- **Contas:** conta corrente, poupança, vale-alimentação/refeição, dinheiro físico. Cada uma tem saldo próprio, e cada lançamento ou transferência o atualiza na hora.
- **Caixinhas:** metas de reserva (viagem, emergência…) presas a uma conta. Guardar ou resgatar dinheiro numa caixinha é uma transferência interna.
  - **Guardar todo mês:** escolha um valor e um dia. Nesse dia o app avisa, e o toque abre o Guardar já preenchido. Quando cai uma receita de Salário, ele também pergunta se você quer guardar.
  - **Contas do ano (IPVA, IPTU, seguro…):** numa conta fixa anual ou semestral, ligue **Guardar um pouco por mês**. O app cria uma caixinha para ela e calcula quanto guardar por mês até o vencimento. Na hora de lançar a conta, ele oferece pagar com o dinheiro da caixinha.
  - Nos dois casos, o dinheiro nunca se move sozinho: você confirma cada Guardar e cada Resgatar.
- **Cartões de crédito:** uma compra no crédito **não** mexe no saldo de nenhuma conta; ela entra na fatura. Só o **pagamento da fatura** tira dinheiro da conta.

### Faturas e ciclos
Cada cartão tem dia de fechamento e de vencimento. O app calcula sozinho em qual fatura cada compra cai, se a fatura está aberta, fechada ou paga e quanto do limite está em uso.

### Lançar rápido
O Lançar é a tela principal. Além de digitar, dá para:
- **repetir** o último lançamento ou um favorito (as combinações que você mais usa) com um toque;
- **falar:** "gastei 45 no supermercado no débito" vira um lançamento preenchido. O reconhecimento é o do próprio Android, de preferência sem internet;
- **fotografar um cupom** ou **compartilhar um comprovante** (imagem, PDF ou texto do banco) com o Pão Duro. A leitura (OCR) acontece no celular;
- **segurar o ícone do app** para abrir direto em Nova despesa, Nova receita, Transferir ou Lançar por voz;
- **usar os widgets** da tela inicial (Ajustes › Widgets na tela inicial): Para gastar hoje, Lançar rápido, Saldo das contas, Resumo do mês, Próximas contas, Faturas dos cartões, Tetos do mês, Caixinhas, Orçamento da casa e Painel.
  - Cada um mostra mais conforme cresce. O Lançar rápido em 1x1 é um botão só, de despesa.
  - Segure o widget (ou use Ajustes) para personalizar: fundo preto para tela AMOLED, transparente ou nas cores do sistema, opacidade, tamanho do texto, o que mostrar e valores escondidos.
  - Com “Ocultar valores” ligado no app, nenhum número vai para os widgets.

Nenhum desses caminhos salva sozinho: o Lançar abre preenchido para você conferir. Se parecer que o lançamento já existe, o app avisa antes.

### Olhar para a frente
- **Fluxo de caixa:** o Início projeta o saldo dos próximos 60 dias, com contas fixas, faturas e receitas que se repetem, e mostra o seu dia mais apertado.
- **Contas fixas, lançar ou ignorar:** quando a conta chega, um toque em **Lançar** registra o pagamento de hoje, de ontem ou de outra data. Se ela não vai ser cobrada (a psicóloga saiu de férias), **Ignorar** tira só aquela cobrança, as do mês ou todas até uma data. Ela some das próximas contas, da previsão, dos avisos e do widget, e dá para desfazer.
- **Fixas detectadas:** um gasto que se repete todo mês com valor parecido aparece como sugestão para **Virar fixa**. Se uma fixa ficar mais cara, o app avisa.
- **Parcelas em aberto:** o Planejar soma o que ainda falta pagar das compras parceladas, mês a mês.

### Entender os gastos
Em **Planejar › Análises**:
- **Onde dá para economizar:** o que passou do seu próprio normal nos últimos três meses, em reais por mês e por ano, com um simulador de corte;
- **O que mudou no mês**, o **ritmo** em relação aos meses anteriores, a **tendência** de receitas e gastos e quanto da renda já sai comprometida;
- **Hábitos:** em que dia da semana você gasta mais e quanto somam os gastos pequenos.

A **revisão da semana** leva dois minutos: mostra os dias sem lançamento e os gastos fora do normal.

### Viagens, eventos e compras grandes
- **Viagem ou evento:** nome, datas e, se quiser, um orçamento. O que você lançar nesses dias entra sozinho e fica fora das médias do mês.
- **Vale parcelar?** mostra os juros embutidos e se a parcela cabe com o que já está comprometido.

### A Dois
O app funciona de três jeitos (Ajustes › Como a casa funciona):
- **só eu:** a parte do casal nem aparece;
- **a dois, cada um com a sua renda:** os gastos em comum são divididos e há um acerto;
- **a dois, com uma renda só:** os gastos são da casa, sem divisão nem acerto. Quem não tem a renda lança e diz se saiu da conta da casa ou do dinheiro que recebeu.

Os dois podem combinar um **orçamento da casa**, no total e por categoria. Com duas rendas, a seção **A Dois** tem ainda:
- um lançamento pode ser marcado como **compartilhado**, com a divisão em porcentagem: 50/50, proporcional à renda ou personalizada;
- as **regras de divisão** pré-preenchem a porcentagem por categoria;
- o **fechamento do mês** mostra quem deve quanto a quem e registra o acerto. O **Pix do acerto** gera o QR Code (ou o copia e cola) com o valor já preenchido.

### Tetos, lembretes e avisos do banco
- **Tetos do mês:** cada categoria pode ter um limite mensal. No Planejar, um toque no teto abre a edição. Com o **Alerta de teto** ligado (Ajustes › Lembretes), o app avisa quando o gasto da categoria chega a 80% e a 100%. O aviso não mostra valores, porque a tela de bloqueio ignora o Modo Privacidade.
- **Contas fixas e faturas:** o app avisa antes do vencimento (ou no dia, se você preferir). Tocar no aviso de uma conta fixa (ou nela, no widget) abre o lançamento já preenchido, com a opção de ignorar; o de uma fatura abre a Carteira.
- **Avisos do banco (opcional):** com a permissão de acesso às notificações, o app lê os avisos de compra e de Pix dos bancos e os põe numa fila em **Avisos do banco**. Nada é lançado sozinho: você confere, ajusta e confirma, em lote se quiser. Tudo é lido e guardado só no celular.

### Sincronização e backup
- **Backup:** um arquivo JSON local (exportar e importar em Ajustes) ou uma pasta visível no Google Drive. O escopo `drive.file` só deixa o app enxergar os arquivos que ele mesmo criou.
- **Sync do casal:** os dados compartilhados são cifrados com **AES-256-GCM** no próprio aparelho, antes de sair dele. A chave vem do pareamento por QR Code, então o Google só vê bytes cifrados. Quem não usa a mesma conta do Drive envia o arquivo cifrado por mensagem. Cada pessoa escreve o próprio arquivo, o que evita conflito de escrita.

### Modo Privacidade
Um toque no ícone de olho do cabeçalho (ou o interruptor em Ajustes) esconde todos os valores da tela, para abrir o app em público.

---

## Rodando localmente

### Requisitos
- **Node.js 22.5 ou mais novo.** Os testes de banco usam o `node:sqlite` embutido.
- **Android SDK** e um emulador ou celular com depuração USB. O caminho mais simples é o Android Studio.
- **JDK 17 ou 21**, só para compilar o APK localmente.

### Primeiros passos
```bash
git clone <url-deste-repositorio> pao-duro
cd pao-duro
npm ci
```

O app usa módulos nativos (SQLite, login do Google, câmera), então **não roda no Expo Go**. Você precisa de um *development build* uma vez:

```bash
npx expo run:android        # compila e instala o development build no emulador/celular
npx expo start              # depois, só o servidor JS (recarrega ao salvar)
npx expo start --web        # a versão do navegador
```

### Verificações
```bash
npm test                    # Jest: regras de domínio + banco real em node:sqlite
npx tsc --noEmit            # typecheck
npx expo lint               # lint
```

O GitHub roda essas três em todo PR, mais o build da versão web (`.github/workflows/ci.yml`).

**Testes no aparelho (E2E):** os fluxos do [Maestro](https://maestro.dev) ficam em `.maestro/` e rodam contra o app instalado num emulador ou celular:

```bash
maestro test -e APP_ID=<android.package do app.json> .maestro/
```

No WSL, use `.claude/skills/maestro-e2e/scripts/maestro.sh test .maestro/`, que chama o Maestro do Windows. Os detalhes estão na skill `maestro-e2e`.

**Usa o Claude Code?** Instale o plugin oficial do Expo (`claude plugin install expo@claude-plugins-official`), com guias de upgrade de SDK, EAS e depuração. O `.mcp.json` do projeto já registra o servidor MCP do Maestro.

### Gerando um APK para instalar no celular
- **Com EAS (nuvem):** `npx eas-cli@latest build --profile preview -p android` gera um APK de distribuição interna. Os perfis estão em `eas.json`.
- **Local (Gradle):** `npx expo prebuild -p android` e depois `cd android && ./gradlew assembleRelease`. O APK sai em `android/app/build/outputs/apk/release/`, assinado com a chave de debug. Para instalar por cima de um build anterior, assine com a mesma chave daquele build.

As pastas `android/` e `ios/` são **geradas** (Continuous Native Generation) e ficam fora do Git. Não edite nada lá dentro: configuração nativa vai em `app.json` ou num config plugin em `plugins/`.

---

## Fazendo o seu próprio app a partir deste repositório

Antes do primeiro build, troque o que identifica o app original:

1. **Identificador do app:** em `app.json`, troque `android.package` e `ios.bundleIdentifier` (hoje `com.lucasteixeira.budgetcontrol`) por um seu, por exemplo `com.seunome.paoduro`. Dois apps com o mesmo pacote não convivem no mesmo celular.
2. **Projeto EAS:** em `app.json`, apague o bloco `extra.eas.projectId` e rode `npx eas-cli@latest init` para criar o seu projeto na sua conta Expo.
3. **Nome e ícone (opcional):** `expo.name`, `expo.slug`, `expo.scheme` e as imagens em `assets/`.
4. **Backup no Google Drive (opcional):** o app funciona sem isso; só o botão de backup no Drive não conecta. Para ligar:
   1. No [Google Cloud Console](https://console.cloud.google.com/), crie um projeto e ative a **Google Drive API**.
   2. Configure a tela de consentimento OAuth com o escopo `.../auth/drive.file` e adicione o seu e-mail como usuário de teste.
   3. Crie um cliente OAuth do tipo **Android** com o seu `android.package` e o **SHA-1** da chave que assina o APK. Use `eas credentials` para ver o SHA-1 da chave do EAS, ou `keytool -list -v` para a de debug.
   4. Não há chave para colar no código: o Google reconhece o app pelo par pacote + SHA-1.

---

## Restaurando dados

Em **Ajustes › Backup e restauração › Restaurar**, escolha um JSON exportado pelo próprio app. A restauração **substitui** todos os dados do aparelho. Backups de versões antigas do app continuam sendo aceitos.

Para importar o extrato de um banco (CSV/OFX), use **Importar extrato**, que mostra uma prévia antes de gravar. A importação também **concilia**: compara o extrato com o que já está no app, importa só o que falta e, se o saldo não bater, oferece ajustar o saldo da conta.

---

## Estrutura de pastas

```
src/
  app/            telas (Expo Router): (tabs)/ = Início, Extrato, Lançar, Carteira, Planejar
  components/     componentes por área (home, statement, launch, wallet, plan, couple, settings…) + ui/ (primitivos)
  context/        FinancialContext (useFinancial) e hooks de domínio em domains/
  db/             schema.ts, migrations/, repositories/, backupRestore.ts, __tests__/
  domain/         regras puras: divisão do casal, fechamentos, casamento de lançamentos, comprovantes, voz,
                  conciliação, fluxo de caixa, fixas detectadas, caixinhas, análises, casa, viagens, Pix, widgets
  hooks/          lógica de tela
  services/       Google Drive, sync E2EE do casal, notificações, relatórios
  theme/          tokens de cor, tipografia e espaçamento
  utils/          dinheiro em centavos, formatação, ciclo de fatura, datas locais
modules/          Expo Modules locais (Kotlin): captura de notificações, comprovante com OCR, voz, widgets
public/           página, manifesto e ícones da versão web (o service worker vem de scripts/)
plugins/          config plugins do Expo (atalhos do ícone, entrada no Compartilhar)
docs/             auditorias de UX e de performance
.maestro/         fluxos E2E do Maestro (subflows/ = trechos reaproveitados)
.claude/skills/   playbooks em Markdown para assistentes de IA
.github/          CI (typecheck, lint, testes e build web em todo PR) e publicação da versão web
```

Mais detalhes: [`AGENTS.md`](AGENTS.md) (para quem vai programar), [`PROJECT-STATE.md`](PROJECT-STATE.md) (retrato completo das telas e do schema) e [`BACKLOG.md`](BACKLOG.md) (próximas features já especificadas).

## Stack
Expo SDK 58 · React Native 0.88 · React 19.3 · Expo Router · expo-sqlite (WAL) · Reanimated · Gesture Handler · Jest

## Licença
Veja [`LICENSE`](LICENSE).
