# A Próxima Jogada

Jogo estático de Pedra, Papel e Tesoura feito com **HTML, CSS e JavaScript puros**. Não usa bibliotecas, build, conta, API ou servidor de jogo. O navegador guarda a partida e o aprendizado em `localStorage`; nada é enviado para fora do dispositivo.

## Como a IA aprende

A previsão é feita no navegador, antes de cada escolha, mas só é revelada depois que a pessoa joga. Uma pequena rede neural feed-forward recebe até cinco rodadas anteriores (jogadas, resposta do computador e resultado), treina online com gradiente descendente e estima probabilidades para Pedra, Papel e Tesoura. Ela compõe oito previsores: frequência recente, repetição, transições de Markov, sequências que já apareceram, reações a situações passadas, resposta a ganhar/perder/empatar, ciclos e a rede neural. O peso dos previsores muda com seus palpites anteriores.

A resposta do computador explora a jogada mais provável, mas mistura essa estratégia com escolhas aleatórias para não virar um padrão fácil de explorar. O painel mede os últimos 30 palpites do conjunto e mostra o palpite isolado da rede neural após cada rodada. A porcentagem é uma estimativa do modelo, não uma probabilidade calibrada nem certeza sobre a pessoa.

## Limite honesto

Pedra, Papel e Tesoura não tem uma solução de previsão equivalente ao xadrez. Contra uma pessoa que escolhe de maneira realmente aleatória, nenhum modelo consegue antecipar as jogadas de forma consistente; uma escolha uniforme acerta cerca de uma em três. A IA foi feita para aprender **padrões repetidos ou reações previsíveis**, não para prometer leitura de mente ou vitória garantida.

## Testes

Com Node.js, sem instalar dependências:

```bash
node --test tests/brain.test.mjs
```
