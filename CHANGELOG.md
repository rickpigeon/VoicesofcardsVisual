# Changelog

## 1.5.0

- Ícones novos em todas as janelas, na barra e nas cartas, num conjunto só. As opções de viagem já salvas continuam com o ícone escolhido.
- *Virar/ocultar* e *Olho* têm ícones diferentes na barra.
- O mapa mostrado aos jogadores aparece marcado na lista de mapas.
- Na janela *Novo mapa*, o campo do código aparece inteiro e o resumo da prévia ficou mais fácil de ler.
- Textos pequenos maiores, foco do teclado sempre visível e nome em todos os botões para leitores de tela.
- "Reduzir movimento" do sistema também para o sinal no mapa.
- Pedidos vindos de outro computador em nome do mestre são recusados.

## 1.4.0

- **Jogadores marcam Viajante Experiente.** Um botão novo na linha de status do mapa:
  - **Marcar:** se alguém do grupo tem o poder do Andarilho, qualquer jogador (ou o mestre) clica em *Viajante Experiente*. Outro clique desmarca.
  - **Efeito:** o dado do Teste de Viagem fica um passo menor, mínimo d6 (LB p. 177). O poder não acumula, então uma marca vale para o grupo todo.
  - **Dia já terminado:** dá para marcar antes de rolar, e o botão Rolar já mostra o dado menor.
  - **Linha de status:** a ameaça mostra os dois dados, por exemplo *Médio (d10 → d8)*. A dica do botão diz quem marcou.
  - **Chat:** avisa quem marcou ou desmarcou.
  - **Controle do mestre:** a opção nova *Jogadores marcam Viajante Experiente no mapa* fica em *Configurar mapa → Poderes de Andarilho no grupo* e vem ligada. Desligada, os jogadores não podem mais mudar a marca e só veem o aviso enquanto o poder está marcado.
- Salvar *Configurar mapa* não desfaz uma marca que um jogador fez enquanto a janela estava aberta.

## 1.3.0

- **105 terrenos novos, com arte própria** (124 no total), em grupos: cidades e áreas habitadas, áreas naturais, masmorras e exploração, mágicas e sobrenaturais, tecnológicas e industriais, sociais e de serviço, e progressão (as dungeons da jornada do herói).
- **7 temas novos no gerador de mapas:**
  - **Reino próspero:** capital com distritos, cidades de vários tipos conforme o lugar (porto na costa, mercantil no rio, subterrânea na montanha…), cidade flutuante, vila amuralhada na fronteira.
  - **Maravilhas naturais:** florestas encantadas e sombrias, cachoeiras, lagos cristalinos, praias, ilhas, oásis, caverna de cristais, vale dos dragões.
  - **Jornada do herói:** dungeons de progressão espalhadas pela distância do início, da primeira à última.
  - **Reinos místicos:** planos mágicos sobre um mar de estrelas com pontes.
  - **Era das máquinas:** steampunk, ferrovias, fábricas, cidade cyberpunk, base espacial e colônia em outro planeta.
  - **Metrópole:** uma cidade inteira com avenidas, distritos e os lugares sociais.
  - **Masmorra:** salas, corredores e celas cercados de rocha, da entrada à cripta real.
- Os 5 temas clássicos continuam gerando os mesmos mapas para o mesmo código.
- **Paleta por grupo:** a ferramenta Pintar mostra um grupo de terrenos por vez, com um seletor no começo da paleta.
- **Listas agrupadas:** o terreno no painel da carta e o preenchimento do mapa em branco usam grupos.
- **Biblioteca de terrenos:** filtro por grupo e busca por nome.
- **Bibliotecas já salvas recebem os terrenos novos** uma vez, com um aviso; os terrenos apagados de propósito não voltam.
- A janela *Novo mapa* agrupa os temas e o resumo da prévia mostra os lugares do tema.

## 1.2.0

- **Veneno cor-de-rosa:** a mana latente de veneno agora usa `#D670A0` no brilho, no ícone, nas bolhas, no pincel da paleta e na linha do chat.
- **Mensagem da mana personalizável:**
  - **Por carta:** campo *Mensagem desta mana* no painel da carta.
  - **Por elemento:** *Configurar mapa → Mana latente → Mensagem por elemento*.
  - **Para o mapa todo:** *Configurar mapa → Mana latente → Mensagem da mana*.
  - **Marcadores:** `{elemento}` e `{lugar}` viram o nome do elemento e o da carta.
  - **Prévia:** cada campo mostra, apagado, a frase que vai valer se ficar em branco.
- **Nova opção *Avisar a mana no chat*:** desmarcada, o mapa deixa de anunciar a mana.
- **Corrigido:** as opções de mana do painel lateral apareciam também em cartas sem mana.

## 1.1.0

- **Jogadores rolam o Teste de Viagem.** Nova opção *Quem rola o Teste de Viagem*:
  - **Automático:** como antes.
  - **O mestre.**
  - **Os jogadores:** a rolagem sai no chat com o nome do jogador, e o mestre confere e aplica.
  - **Botão Rolar:** com o mestre ou os jogadores rolando, o botão aparece na linha de status, e o grupo só segue viagem depois do teste do dia.
- **Integração opcional com o Lookfar:**
  - O botão **Rolar** abre o Teste de Viagem do Lookfar já com a ameaça do dia e os poderes de Andarilho.
  - A rolagem do Lookfar fecha o dia no mapa.
  - Funciona só com o Lookfar ativo; sem ele, o mapa usa o próprio teste.
- **Token do grupo novo e personalizável:**
  - **Token padrão:** o novo token Grupo.
  - **Tokens prontos:** Estandarte (o antigo), Caravana, Navio, Aeronave e Bússola.
  - **Imagem própria:** inclusive arrastando um ator.
  - **Aparência:** moldura em anel ou sem moldura, cor do anel, tamanho e nome sob o token.
- **Mana latente:**
  - O mestre marca cartas energizadas por ar, raio, trevas, terra, fogo, gelo, luz ou veneno, com um pincel na paleta ou pelo painel da carta.
  - Cada elemento tem um efeito animado.
  - Há a opção *Só o mestre vê a mana*.
  - A primeira chegada do grupo avisa no chat.
  - O gerador não cria mana.
- **Gerador de mapas: início do grupo.** O grupo pode começar numa aldeia sorteada, na cidade ou na carta clicada na prévia, que pode virar uma aldeia. No mapa em branco, o clique também escolhe o início.
- **Tudo em português:** o módulo carrega o próprio pt-BR mesmo com o Foundry em inglês. A configuração *Idioma do Atlas de Cartas* volta ao idioma do Foundry. Os botões Sim/Não dos diálogos do módulo também saem em português.
- Mapas da 1.0 continuam funcionando: *Rolar sozinho* desligado vira *O mestre*, e uma imagem do grupo já escolhida vira *Imagem própria*.

## 1.0.2

- **Corrigido:** criar um mapa novo falhava com o erro "Cannot set property state". A janela *Novo mapa* usava o nome `state`, que o Foundry reserva para o estado da janela.

## 1.0.1

- **Corrigido:** o botão *Novo mapa* não abria nada em alguns mundos. Agora ele abre uma janela própria, que não depende do diálogo padrão do Foundry.
- **Novo: gerador de mapas.** Cinco temas (Continente, Arquipélago, Deserto, Terras geladas, Floresta selvagem), quatro tamanhos ou tamanho personalizado, prévia ao vivo e um código que recria sempre o mesmo mapa. Cada mapa traz cidade, aldeias com nome, estradas, rios, refúgios, masmorras, ruínas e tesouros com texto de chegada; no arquipélago, rotas marítimas ligam as ilhas.
- Erros do módulo aparecem na tela como aviso vermelho, e não só no console do navegador.
- Os botões da janela do mapa são acionados pelo próprio módulo.
- Os diálogos da mão de opções passam o conteúdo como texto, formato aceito em todas as versões v13 e v14.
- A biblioteca de terrenos e as opções de viagem são gravadas como `{ list: [...] }`. O formato da 1.0.0 continua sendo lido.

## 1.0.0

- Primeira versão: mapa de cartas viradas para baixo, grupo único, cartas que giram ao revelar.
- Ferramentas do mestre: andar, selecionar/editar carta, pintar terreno, virar/ocultar, posicionar o grupo, ver como jogador.
- Teste de Viagem de Fabula Ultima (LB p. 106-109) por dia de viagem, com Viajante Experiente, Caçador de Tesouros e Prático.
- Mão de opções de viagem para os jogadores (descanso, inventário, PI, serviços, novo lugar com PF, regras opcionais).
- Biblioteca de terrenos e opções editáveis, exportação/importação de mapas em JSON, pt-BR e inglês.
- Compatível com Foundry v13 e v14.
