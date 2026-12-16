# X Plus

<!-- xp:readme -->
<p align="center">

<img src="https://raw.githubusercontent.com/NemoKing1210/x-plus/main/site/src/assets/favicon.svg" width="72" height="72" alt="X Plus">

</p>

<p align="center">

[![CI](https://github.com/NemoKing1210/x-plus/actions/workflows/ci.yml/badge.svg)](https://github.com/NemoKing1210/x-plus/actions/workflows/ci.yml)
[![Site](https://img.shields.io/badge/website-nemoking1210.github.io-1d9bf0?style=for-the-badge&labelColor=0f1419)](https://nemoking1210.github.io/x-plus/)
[![Instalar userscript](https://img.shields.io/badge/Install-userscript-0f1419?style=for-the-badge&labelColor=1d9bf0)](https://raw.githubusercontent.com/NemoKing1210/x-plus/main/x-plus.user.js)
[![Licença: MIT](https://img.shields.io/badge/License-MIT-blue.svg?style=for-the-badge)](https://github.com/NemoKing1210/x-plus/blob/main/LICENSE)
[![Versão](https://img.shields.io/badge/version-0.17.10-green?style=for-the-badge)](https://github.com/NemoKing1210/x-plus/blob/main/CHANGELOG.md)

</p>

<p align="center">

[English](https://github.com/NemoKing1210/x-plus/blob/main/README.md) · [Русский](https://github.com/NemoKing1210/x-plus/blob/main/README.ru.md) · [中文](https://github.com/NemoKing1210/x-plus/blob/main/README.zh.md) · [Español](https://github.com/NemoKing1210/x-plus/blob/main/README.es.md) · **Português** · [Deutsch](https://github.com/NemoKing1210/x-plus/blob/main/README.de.md) · [Français](https://github.com/NemoKing1210/x-plus/blob/main/README.fr.md) · [日本語](https://github.com/NemoKing1210/x-plus/blob/main/README.ja.md)

</p>
<!-- /xp:readme -->

Um userscript para o [X](https://x.com) (x.com / twitter.com) que adiciona
**tradução de posts no lugar**, **download de mídia** (vídeos, GIFs e fotos),
uma série de **limpezas da interface** e um **editor de aparência** — tudo
configurável em um único painel que acompanha os temas claro, esmaecido e escuro do X.

Funciona com o design atual do X e com o anterior: o script detecta qual
layout a página está usando e se adapta sozinho.

> Não afiliado ao X Corp. / Twitter.

## Capturas de tela

Feitas com o userscript compilado em uma sessão real do x.com com login.

![Painel de configurações do X Plus com as abas Geral, Tradução, Captura, Mídia, Shorts, Aparência, Interface, Filtragem, Cache, Backup, Novidades e Sobre](https://raw.githubusercontent.com/NemoKing1210/x-plus/main/docs/screenshots/settings-panel.png)

| | |
|---|---|
| ![Publicação em russo traduzida no lugar, com Mostrar original e o botão de câmera](https://raw.githubusercontent.com/NemoKing1210/x-plus/main/docs/screenshots/translation.png)<br>**Tradução** — no lugar, com *Mostrar original*, o botão de câmera e a imagem | ![Modo Shorts com a publicação atual centralizada e as vizinhas desfocadas](https://raw.githubusercontent.com/NemoKing1210/x-plus/main/docs/screenshots/shorts.png)<br>**Shorts** — uma publicação por vez, botões de seta, vizinhas desfocadas |
| ![Seletor de download com 1080p, 720p, 360p e 270p e suas taxas de bits](https://raw.githubusercontent.com/NemoKing1210/x-plus/main/docs/screenshots/media-download.png)<br>**Download de mídia** — cada versão com sua taxa de bits, ou a melhor / um limite de resolução / a menor | ![Aba Filtragem com regras e condições](https://raw.githubusercontent.com/NemoKing1210/x-plus/main/docs/screenshots/filtering.png)<br>**Filtragem** — um construtor de regras com condições de autor, texto, idioma, mídia e sinalizadores |
| ![A aba Aparência com um destaque violeta, fundo tingido e as cores aplicadas ao X](https://raw.githubusercontent.com/NemoKing1210/x-plus/main/docs/screenshots/appearance.png)<br>**Aparência** — temas, predefinições de destaque, fundos, fontes e efeitos, para o X Plus e, opcionalmente, para o X | |

Também: artigos do X traduzidos parágrafo a parágrafo, uma publicação copiada
para a área de transferência como PNG, galeria rápida de fotos e prévia de cada
regra de limpeza ao passar o mouse.

## Instalação

1. Instale um gerenciador de userscripts: [Tampermonkey](https://www.tampermonkey.net/),
   [Violentmonkey](https://violentmonkey.github.io/) ou
   [ScriptCat](https://scriptcat.org/).
2. Instale pela URL raw (o script se atualiza sozinho a partir da `main`):

```
https://raw.githubusercontent.com/NemoKing1210/x-plus/main/x-plus.user.js
```

| Gerenciador | Caminho |
|-------------|---------|
| Tampermonkey | Painel → **Utilitários** → **Instalar de URL** |
| Violentmonkey | Painel → **+** → **Instalar de URL** |
| ScriptCat | **Instalar de URL** com a URL raw |
| Manual | Abra `x-plus.user.js`, copie, crie um novo script e cole |

Abra as configurações pelo item **X Plus** no menu esquerdo do X ou pelo menu do
gerenciador de userscripts.

## Recursos

### Tradução

O mesmo motor do [x-translator](https://github.com/NemoKing1210/x-translator):

- Controle **Traduzir** no cabeçalho de cada post, resposta e post citado
- **Artigos do X**: o botão Traduzir no cabeçalho do artigo (ao lado do Grok)
  traduz parágrafo a parágrafo (título, listas e legendas incluídos) — links,
  quebras de linha e títulos em negrito são preservados; aparece abaixo de cada
  parágrafo ou no lugar dele
- Modos — ao clicar no botão, ou **automático** assim que um post fica visível
  (opcionalmente apenas para contas selecionadas)
- Exibição — **substituir** o texto no lugar (padrão), ou um painel separado com
  *Mostrar original*, *espiar o original ao passar o mouse* ou uma visão
  *dividida* original + tradução
- Provedores — Google (sem chave), DeepL, Microsoft, compatível com OpenAI,
  Yandex, LibreTranslate
- Lista de bloqueio por conta, listas de idiomas de origem permitidos /
  bloqueados, ignorar posts que o X já traduziu e entradas no menu ⋮ do post
- Erros de tradução (“Não foi possível traduzir. Tente novamente.”) ficam
  ocultos por padrão — um interruptor os traz de volta
- Links e emojis preservados: URLs e hashtags sobrevivem à tradução intactos
- Cache local com TTL, medidor de uso e limite de tamanho flexível

### Capturas

- Botão de câmera ao lado de **Traduzir** no cabeçalho do post: abre um menu de
  captura
- **Copiar imagem** coloca o post — como aparece na página, incluindo o tema
  atual, o texto traduzido, a mídia, a citação e a linha de ações — na área de
  transferência como PNG
- **Pré-visualizar** abre o resultado primeiro na galeria integrada — aproxime e
  depois salve ou copie por lá
- **Salvar imagem** baixa o post como PNG ou JPEG (JPEG é mais leve; um fundo
  transparente vira a cor do tema)
- **Copiar texto** e **Copiar link** pegam o texto ou o link permanente
- Opções rápidas no menu: fundo (tema da página, branco, preto, transparente ou
  qualquer cor), escala da imagem (automática, 1×, 2×, 3×) e a linha de ações; as
  mudanças são salvas
- **Configurações de captura…** abre a aba completa; o menu pode ser desativado
  para copiar com um clique (e *Salvar como arquivo* baixa o PNG)
- Vídeos e GIFs são capturados pelo quadro de capa
- Quando o navegador não consegue colocar imagens na área de transferência
  (Firefox), o PNG é salvo como arquivo
- Desativado por padrão

### Download de mídia

- Botão na barra de ações do post e (opcionalmente) sobre cada vídeo / foto
- Vídeos, GIFs e fotos; posts citados incluídos
- Qualidade do vídeo: melhor, até 1080 / 720 / 480p, menor arquivo ou
  **perguntar sempre** (o seletor lista todas as versões com seu bitrate)
- Fotos em qualidade original ou grande; cada foto pode ser baixada ou copiada
  para a área de transferência como PNG; vários arquivos → perguntar ou baixar
  todos
- Modelo de nome de arquivo: `{user}` `{id}` `{date}` `{time}` `{n}` `{quality}`
  `{type}` `{text}`
- Aviso de progresso; funciona sem login pelo endpoint público de sindicação do
  X e recorre à sua sessão para posts que ele não retorna
- Fotos maiores ao navegar pela linha do tempo (opcional); voltar para “padrão”
  (ou desativar a mídia) restaura as versões próprias do X
- Galeria de fotos (opcional): um clique em uma foto do post abre uma galeria
  em tela cheia em vez da página de foto do X — sem respostas ou linha do tempo;
  todas as fotos do post com miniaturas (a faixa rola com a roda), `←` / `→`
  (e `↑` / `↓` ou os botões acima das miniaturas para o post anterior /
  seguinte com fotos, para o qual a página rola suavemente),
  deslize, zoom, download, cópia para a área de transferência e
  abrir original; os vídeos da página pausam enquanto a galeria está aberta
  (Ctrl / Cmd / Shift + clique ainda abrem o visualizador do X)
- Fotos com link (opcional): uma foto dentro de um link (post promovido ou de
  produto) também abre na galeria em vez de seguir o link, e no topo aparece um
  botão de destaque com o domínio de destino que abre o link; o interruptor
  vem ativado por padrão
- Zoom do visualizador de fotos: roda, arrastar, clique duplo, `+` / `-` / `0`,
  pinça em telas de toque

### Modo Shorts

Navegue pelo feed um post por vez, como o YouTube Shorts (opcional).

- A roda do mouse ou `↑` / `↓` (também `J` / `K`) vão para o post anterior /
  seguinte e o centralizam (`Espaço` avança, `Shift` + `Espaço` volta)
- A tradução automática (Tradução → modo automático) pode ser limitada ao post
  atual — ela começa quando o post fica um momento no centro, então os posts que
  você passa não gastam requisições à API; o próximo post pode ser traduzido
  antecipadamente (uma requisição, nada é mostrado até você chegar) para a troca
  ser instantânea (ativado por padrão; o botão Traduzir continua funcionando em
  todos os lugares)
- Vídeos tocam apenas no post atual: os dos posts vizinhos ficam pausados, e um
  vídeo é pausado quando você sai do post dele (volta a tocar quando você
  retorna)
- Botões redondos ↑ / ↓ ao lado do post atual alternam os posts com o mouse
- Posts unidos pela linha de thread (uma resposta abaixo do post, uma thread
  própria) contam como um só: são destacados, centralizados e percorridos juntos
- O post atual cresce um pouco e os ao redor ficam desfocados; tamanho,
  desfoque, opacidade do anterior / seguinte e velocidade da transição são
  ajustáveis
- Rolagem automática (opcional): passa sozinha para o próximo post após um tempo
  definido (1–60 s); um vídeo mais longo segura o post até ter realmente
  reproduzido até o fim (um início tardio, buffering ou um avanço não fazem a
  rolagem pular antes), e a contagem espera enquanto o ponteiro está nos botões
  de seta. Pausar o vídeo pausa a contagem, e pausar a rolagem pausa o vídeo;
  retomar traz os dois de volta. O progresso é um anel ao redor do botão
  “próximo”, ou uma barra no topo do post quando os botões estão ocultos; o
  indicador pode ser trocado nas configurações; o botão de reproduzir / pausar
  fica sob as setas, e uma tecla (`P` por padrão, alterável nas configurações)
  pausa e retoma a rolagem — ao lado da barra, uma pequena etiqueta mostra a
  tecla; a pausa é lembrada, então permanece após abrir um post e voltar ou
  recarregar a página (desligar e ligar a rolagem automática a inicia novamente)
- Ative nas configurações (aba Shorts) ou com o interruptor ao lado do lembrete
  de `Ctrl + M` no canto inferior esquerdo
- Funciona nos feeds (Início, perfis, busca, listas), não na página de um post;
  um post mais alto que a tela rola normalmente até chegar à borda

### Interface

Regras de limpeza com interruptores: posts promovidos, contagens de
visualizações, selos de verificação, botões do Grok, a caixa de postagem e as
abas do feed, o bloco *Quem seguir* que o X insere na linha do tempo, a coluna
direita (busca, oferta Premium, tendências, *Quem seguir*, links do rodapé),
itens do menu esquerdo (logotipo, Explorar, Notificações, Chat, Chamadas, Grok,
Histórico, Creator Studio, Premium, botão de postar, menu da conta…) e os
painéis flutuantes do Grok / Chat, e o mini cartão de perfil que aparece ao
passar o cursor sobre um nome ou avatar. Passe o mouse sobre uma configuração para
visualizá-la: o escurecimento e o desfoque desaparecem e o elemento afetado na
página atrás do painel é contornado (mostrado mesmo se estiver oculto).

Se a introdução ao iniciar estiver ativada em Geral, uma breve introdução congela
a página enquanto as configurações são aplicadas, e então os posts na tela
aparecem um após o outro — a limpeza e os controles injetados nunca surgem de
repente. Vem desativada por padrão e respeita a preferência
`prefers-reduced-motion`.

Uma seção **Post** separada estiliza um post e suas partes: posts como cartões
(contorno, preenchimento ou sombra, raio dos cantos ajustável), espaço entre
posts, preenchimento interno, sem divisores, tamanho do texto, formato do avatar
(círculo, arredondado ou quadrado) e ocultação de avatares, posts citados,
imagens, vídeos, prévias de links, artigos, o aviso “Idioma de origem”,
@identificadores, a barra de ações, contagens de visualizações, selos de
verificação e o botão do Grok.

### Aparência

Deixe o X Plus — e, se quiser, o próprio X — com a sua cara.

- **Tema:** Auto (seguir o X), Claro, Suave ou Escuro; aplica-se na hora à
  interface do X Plus, mesmo que o X esteja em outro tema
- **Destaque:** nove predefinições, seletor de cor e campo hexadecimal; o hover,
  os brilhos suaves, as bordas e o texto dos botões preenchidos vêm do destaque e
  continuam legíveis
- **Fundo:** o do tema, um tom do destaque ou qualquer cor — texto, texto
  esmaecido, bordas e superfícies elevadas se adaptam
- **Fontes:** igual ao X, sistema, com serifa, monoespaçada ou a sua própria
  pilha, para o X Plus e opcionalmente para o X
- **Efeitos:** painéis, menus e avisos de vidro (desfocados) e movimento reduzido
  na interface do X Plus
- **Estilo da página inteira:** a paleta é aplicada ao próprio X — pelas
  variáveis de design na versão atual e como fundo, texto e fonte nas antigas
- Cada escolha aparece na hora no painel encaixado; **Cancelar** restaura a
  aparência anterior e desativar a aba remove todos os vestígios

### Filtragem

Um construtor de regras para ocultar posts que você não quer ver, separado da
limpeza da interface.

- Um post é ocultado quando corresponde a **qualquer** regra; dentro de uma
  regra, as condições são combinadas com **todas** (E) ou **qualquer** (OU)
- Condições sobre o nome do autor, @identificador, texto do post, idioma, mídia
  (foto, vídeo ou GIF), anexos (cartão de link, post citado, enquete, artigo) e
  marcadores (promovido, autor verificado, contexto de repost / fixado)
- Operadores de texto: contém / não contém, palavra inteira, começa com /
  termina com, exatamente / não exatamente, vazio / não vazio, expressão
  regular
- Compatível com emojis: uma bandeira ou emoji no nome do autor ou no texto é
  comparado como você o vê
- **Testar nesta página** contorna e conta os posts correspondentes — incluindo
  os já ocultos — antes de salvar
- A ocultação acontece ao vivo durante a rolagem e remove toda a célula do post,
  sem deixar espaço vazio; o post em destaque na página de post nunca é oculto
- Interruptor geral e um interruptor por regra

### Filtros do histórico

Um cartão de filtros nas páginas de **Salvos** (`x.com/i/history`) e
**Curtidas** (`x.com/i/history/likes`), entre o cabeçalho e a lista.

- **Data:** qualquer data, hoje, os últimos 7 / 30 / 90 dias, este ano ou um
  intervalo personalizado De–Até (inclusive, no seu calendário local)
- **Mídia:** fotos, vídeo, qualquer mídia ou posts sem mídia
- **Contém:** links, enquetes, citações ou artigos — fica o post que
  corresponder a qualquer um dos tipos escolhidos
- **Pesquisa:** cada termo precisa aparecer no texto, no nome do autor ou no
  @identificador
- O cartão mostra quantos posts carregados estão visíveis do total, recolhe até
  o cabeçalho e **Redefinir** limpa todos os filtros com um clique; os filtros
  permanecem até você mudá-los, e o recurso tem seu próprio interruptor em
  Configurações → Histórico
- As datas vêm do próprio post: a página atual não mostra hora, então o cartão
  lê a data de criação codificada no id do X; posts anteriores a 2010 não têm
  essa data e um filtro de data os deixa de fora

### Configurações

- Abra e feche com **Ctrl + M** (um lembrete discreto fica no canto inferior
  esquerdo; pode ser desativado em Geral), pelo item do menu esquerdo ou pelo
  menu do gerenciador de userscripts
- Abas: **Geral · Aparência · Tradução (incl. provedor) · Captura · Mídia ·
  Shorts · Interface · Filtragem · Histórico · Cache · Backup · Novidades · Sobre**; o painel
  fica encaixado à direita e empurra a página, então cada mudança aparece na
  hora — **Salvar** mantém e **Cancelar** restaura o que você tinha; numa janela
  estreita o painel ocupa a tela inteira em vez de espremer a página
- Idiomas da interface: English, Русский, 中文, Español, Português, Deutsch,
  Français, 日本語 (ou automático)
- Notificações: ativadas / desativadas, canto, duração
- **Backup:** exportar / importar todas as configurações em JSON, restaurar os
  padrões
- **Novidades:** os destaques de cada versão, com um ponto na aba quando chega
  algo novo desde a última visita

## Limitações

- A tradução de artigos preserva links, quebras de linha e **linhas** em negrito
  / itálico; palavras em negrito ou itálico dentro de uma frase são exibidas
  como texto simples na tradução.
- Apenas versões **MP4** podem ser salvas. Vídeos que o X publica somente como
  stream HLS são informados como não baixáveis.
- O recurso GraphQL para posts restritos depende da API interna do X e pode
  parar de funcionar quando o X a alterar; o caminho principal (sindicação) não.
- O X muda sua estrutura com frequência. Se um botão, regra de ocultação ou
  posição parar de funcionar, os seletores a ajustar estão em
  [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md#verifying-x-selectors).
- As requisições de tradução vão para o provedor escolhido (Google por padrão) a
  partir do seu navegador. As chaves de API ficam no armazenamento do userscript
  — elas são incluídas na exportação JSON, então mantenha esse arquivo privado.

## Mais scripts Plus

A mesma abordagem — um painel de ajustes, a mesma aparência — para outros sites.

| Script | O que faz | Instalar |
| --- | --- | --- |
| [Steam Plus](https://github.com/NemoKing1210/steam-plus) | Tradução e painel de ajustes para a loja e a comunidade do Steam. | [Instalar](https://raw.githubusercontent.com/NemoKing1210/steam-plus/main/steam-plus.user.js) |
| [YouTube Plus](https://github.com/NemoKing1210/youtube-plus) | Remove a poluição visual e melhora o player. | [Instalar](https://raw.githubusercontent.com/NemoKing1210/youtube-plus/main/youtube-plus.user.js) |
| [GitHub Plus](https://github.com/NemoKing1210/github-plus) | Painel de ajustes e galeria em tela cheia para imagens em Markdown renderizado. | [Instalar](https://raw.githubusercontent.com/NemoKing1210/github-plus/main/github-plus.user.js) |
| [Letterboxd Plus](https://github.com/NemoKing1210/letterboxd-plus) | Notas externas de filmes e melhorias de interface. | [Instalar](https://raw.githubusercontent.com/NemoKing1210/letterboxd-plus/main/letterboxd-plus.user.js) |
| [Backloggd Plus](https://github.com/NemoKing1210/backloggd-plus) | Informações extras de jogos e uma interface mais rica. | [Instalar](https://raw.githubusercontent.com/NemoKing1210/backloggd-plus/main/backloggd-plus.user.js) |

## Desenvolvimento

```bash
npm install
npm run build      # compila + atualiza x-plus.user.js / x-plus.user.min.js / x-plus.meta.js na raiz
npm run ci         # verificação de i18n e README + build + verificação de artefatos
npm run harness    # página simulada do x.com para testes manuais
```

Arquitetura, como adicionar um recurso / provedor / regra de limpeza e a
checklist de lançamento: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md),
[docs/DEVELOPMENT.md](docs/DEVELOPMENT.md), [AGENTS.md](AGENTS.md).

## Licença

[MIT](LICENSE)
