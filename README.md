# Livre-arbítrio

Pedra, Papel e Tesoura em uma única tela, feito com HTML, CSS e JavaScript puros. A interface mostra apenas o título, o placar e as três jogadas; depois de cada escolha, revela o palpite e o resultado na mesma tela.

Não há dependências, build, API ou servidor de jogo. O aprendizado fica no armazenamento local do navegador.

## Como a IA aprende

Antes do clique, o jogo calcula um palpite sem mostrá-lo. Uma pequena rede neural feed-forward aprende com até cinco rodadas anteriores; outros previsores acompanham frequência, repetições, transições de Markov, sequências, reações, resultados e ciclos. Os pesos dos previsores se ajustam segundo o desempenho. Depois da escolha, o jogo revela a aposta principal e a estimativa do modelo. As jogadas e os pesos ficam no `localStorage` deste navegador.

## Limite honesto

Não existe um “Stockfish” para prever Pedra, Papel e Tesoura: contra escolhas realmente aleatórias, nenhum modelo prevê de forma consistente. A IA tenta explorar hábitos e padrões — sem prometer leitura de mente ou vitória garantida — e randomiza as próprias respostas para não ficar fácil de explorar.

## Testes

Com Node.js, sem instalar dependências:

```bash
node --test tests/brain.test.mjs
```
