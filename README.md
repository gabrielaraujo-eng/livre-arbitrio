# Livre-arbítrio

> Pedra, papel e tesoura no navegador, contra uma IA que aprende seus padrões. Feito com HTML, CSS e JavaScript puros.

![Top Language](https://img.shields.io/github/languages/top/gabrielaraujo-eng/livre-arbitrio)
![Languages Count](https://img.shields.io/github/languages/count/gabrielaraujo-eng/livre-arbitrio)
![Code Size](https://img.shields.io/github/languages/code-size/gabrielaraujo-eng/livre-arbitrio)
![Repository Size](https://img.shields.io/github/repo-size/gabrielaraujo-eng/livre-arbitrio)
![Link Checker](https://github.com/gabrielaraujo-eng/livre-arbitrio/actions/workflows/link-checker.yml/badge.svg)

<p align="center">
  <a href="https://gabrielaraujo-eng.github.io/livre-arbitrio/">
    <img src="./assets/social-banner-1200x675.png" alt="Banner de Livre-arbítrio: pedra, papel e tesoura diante da pergunta sobre o livre-arbítrio." width="100%" />
  </a>
</p>

<p align="center"><strong><a href="https://gabrielaraujo-eng.github.io/livre-arbitrio/">▶ Jogar Livre-arbítrio</a></strong></p>

O jogo mostra o título, o placar e as três jogadas; depois de cada escolha, revela o palpite e o resultado na mesma tela.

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
