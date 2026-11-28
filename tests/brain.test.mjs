import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MOVES,
  chooseMachineMove,
  createBrainState,
  observe,
  outcomeFor,
  predict
} from '../src/brain.js';

function record(player, ai = 'tesoura', outcome = 'win') {
  return { player, ai, outcome };
}

test('a previsão inicial é uma distribuição válida e equilibrada', () => {
  const forecast = predict([], createBrainState());
  assert.equal(forecast.probabilities.length, 3);
  assert.ok(forecast.probabilities.every((value) => Number.isFinite(value) && value >= 0));
  assert.ok(Math.abs(forecast.probabilities.reduce((sum, value) => sum + value, 0) - 1) < 1e-9);
  assert.ok(forecast.probabilities.every((value) => value > 0.2 && value < 0.5));
});

test('o conjunto aprende uma tendência repetida sem afirmar certeza', () => {
  const history = Array.from({ length: 24 }, () => record('pedra'));
  const forecast = predict(history, createBrainState());
  assert.ok(forecast.probabilities[0] > 0.55, JSON.stringify(forecast.probabilities));
  assert.ok(forecast.probabilities[0] < 1);
});

test('a rede neural aprende online uma escolha repetida', () => {
  let brain = createBrainState();
  const history = [];
  for (let turn = 0; turn < 60; turn += 1) {
    const forecast = predict(history, brain);
    brain = observe(brain, history, 'pedra', forecast);
    history.push(record('pedra'));
  }
  const neural = predict(history, brain).byExpert.rede;
  assert.ok(neural[0] > 0.9, JSON.stringify(neural));
});

test('Markov e correspondência de sequências aproveitam alternância', () => {
  const history = Array.from({ length: 20 }, (_, index) => record(index % 2 === 0 ? 'pedra' : 'papel'));
  const forecast = predict(history, createBrainState());
  assert.ok(forecast.probabilities[0] > forecast.probabilities[1]);
});

test('o resultado de Pedra-Papel-Tesoura segue as regras', () => {
  assert.equal(outcomeFor('pedra', 'tesoura'), 'win');
  assert.equal(outcomeFor('papel', 'papel'), 'draw');
  assert.equal(outcomeFor('tesoura', 'pedra'), 'loss');
});

test('a resposta da IA permanece dentro das três jogadas possíveis', () => {
  const state = createBrainState();
  const forecast = predict([], state);
  const chosen = new Set(Array.from({ length: 240 }, () => MOVES[chooseMachineMove(forecast)]));
  assert.deepEqual([...chosen].sort(), [...MOVES].sort());
});
