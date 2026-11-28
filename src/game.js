import {
  MOVES,
  MOVE_LABELS,
  chooseMachineMove,
  createBrainState,
  moveIndex,
  observe,
  outcomeFor,
  predict,
  sanitiseBrainState,
  trimHistory
} from './brain.js';

const STORAGE_KEY = 'a-proxima-jogada-v1';
const MAX_VISIBLE_HISTORY = 6;
const MOVE_ICONS = {
  pedra: '<svg viewBox="0 0 48 48" fill="none"><path d="m8 31 3-10 8-8 11 2 9 9-2 12-9 5-12-2-8-8Z" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="m11 21 8 2 5-8m-5 8 3 10m7-17-2 7 10 1m-15 9 9 1 7-5" stroke="currentColor" stroke-width="1.1" stroke-linecap="round" opacity=".72"/><circle cx="33.5" cy="31.5" r="1.4" fill="currentColor"/></svg>',
  papel: '<svg viewBox="0 0 48 48" fill="none"><path d="M13 7.5h16l8 8V40H13V7.5Z" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"/><path d="M29 7.5v8h8M18 23h14M18 28h14M18 33h9" stroke="currentColor" stroke-width="1.25" stroke-linecap="round"/><path d="M17 12h7" stroke="currentColor" stroke-width="1.1" stroke-linecap="round" opacity=".55"/></svg>',
  tesoura: '<svg viewBox="0 0 48 48" fill="none"><circle cx="12.5" cy="14" r="5.5" stroke="currentColor" stroke-width="1.7"/><circle cx="12.5" cy="34" r="5.5" stroke="currentColor" stroke-width="1.7"/><path d="m17 17 20 20M17 31 37 11M18 24l7-1" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/><circle cx="26" cy="23" r="1.4" fill="currentColor"/></svg>'
};

const $ = (selector) => document.querySelector(selector);
const choiceButtons = [...document.querySelectorAll('[data-move]')];
const resultRegion = $('#round-result');
const resultBadge = $('#result-badge');
const probabilityList = $('#probability-list');
const historyList = $('#history-list');
const resetDialog = $('#reset-dialog');

function validRecord(record) {
  return record
    && MOVES.includes(record.player)
    && MOVES.includes(record.ai)
    && ['win', 'draw', 'loss'].includes(record.outcome);
}

function cleanHistory(value) {
  if (!Array.isArray(value)) return [];
  return trimHistory(value.filter(validRecord).map((record) => {
    const forecast = record.forecast;
    if (!forecast || !Array.isArray(forecast.probabilities) || forecast.probabilities.length !== 3) {
      return { player: record.player, ai: record.ai, outcome: record.outcome };
    }
    return {
      player: record.player,
      ai: record.ai,
      outcome: record.outcome,
      forecast: {
        probabilities: forecast.probabilities.map((number) => Number.isFinite(number) ? Math.max(0, number) : 1 / 3),
        byExpert: forecast.byExpert && typeof forecast.byExpert === 'object' ? forecast.byExpert : null,
        confidence: Number.isFinite(forecast.confidence) ? forecast.confidence : 1 / 3,
        sampleSize: Number.isFinite(forecast.sampleSize) ? forecast.sampleSize : 0
      }
    };
  }));
}

function emptyState() {
  return {
    brain: createBrainState(),
    history: [],
    scores: { win: 0, draw: 0, loss: 0 },
    roundsPlayed: 0
  };
}

function loadState() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    if (!saved || saved.version !== 1) return emptyState();
    const history = cleanHistory(saved.history);
    const scores = saved.scores || {};
    return {
      brain: sanitiseBrainState(saved.brain),
      history,
      scores: {
        win: Math.max(0, Number.parseInt(scores.win, 10) || 0),
        draw: Math.max(0, Number.parseInt(scores.draw, 10) || 0),
        loss: Math.max(0, Number.parseInt(scores.loss, 10) || 0)
      },
      roundsPlayed: Math.max(history.length, Number.parseInt(saved.roundsPlayed, 10) || 0)
    };
  } catch {
    return emptyState();
  }
}

let game = loadState();
let pendingForecast = predict(game.history, game.brain);
let pendingMachineMove = chooseMachineMove(pendingForecast);
let roundLocked = false;
let storageAvailable = true;

function persist() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      version: 1,
      brain: game.brain,
      history: game.history,
      scores: game.scores,
      roundsPlayed: game.roundsPlayed
    }));
    storageAvailable = true;
  } catch {
    storageAvailable = false;
  }
}

function iconMarkup(move) {
  return MOVE_ICONS[move] || '';
}

function argmax(values) {
  let best = 0;
  for (let index = 1; index < values.length; index += 1) {
    if (values[index] > values[best]) best = index;
  }
  return best;
}

function percent(value) {
  return `${Math.round(Math.max(0, Math.min(1, value)) * 100)}%`;
}

function updateScoreboard() {
  $('#score-player').textContent = String(game.scores.win);
  $('#score-draw').textContent = String(game.scores.draw);
  $('#score-machine').textContent = String(game.scores.loss);
  $('#round-number').textContent = String(game.roundsPlayed + 1).padStart(2, '0');
  $('#history-total').textContent = String(game.roundsPlayed).padStart(2, '0');
}

function predictionRecords() {
  return game.history.filter((record) => Array.isArray(record.forecast?.probabilities)).slice(-30);
}

function renderObserverStats() {
  const records = predictionRecords();
  const count = records.length;
  const hits = records.reduce((total, record) => (
    total + (argmax(record.forecast.probabilities) === moveIndex(record.player) ? 1 : 0)
  ), 0);
  const accuracy = count ? hits / count : 0;
  $('#stat-count').textContent = String(count);
  $('#stat-accuracy').textContent = count ? percent(accuracy) : '—';
  $('#accuracy-fill').style.width = count ? `${Math.round(accuracy * 100)}%` : '0%';
  const track = $('.accuracy-track');
  track.setAttribute('aria-valuenow', String(Math.round(accuracy * 100)));
  if (count === 0) {
    $('#sample-note').textContent = 'Ainda sem amostra. Uma escolha aleatória acerta, em média, 1 de cada 3 vezes.';
  } else if (count < 10) {
    $('#sample-note').textContent = `${count} ${count === 1 ? 'palpite avaliado' : 'palpites avaliados'}; ainda é pouca amostra. O acaso costuma acertar perto de 33%.`;
  } else {
    $('#sample-note').textContent = `Últimos ${count} palpites. Se você jogar aleatoriamente, nenhum modelo consegue prever você de forma consistente.`;
  }
}

function outcomeLabel(outcome) {
  if (outcome === 'win') return 'VOCÊ VENCEU';
  if (outcome === 'loss') return 'PONTO DELA';
  return 'EMPATE';
}

function resultReflection(record, forecast) {
  const predictedMove = MOVES[argmax(forecast.probabilities)];
  const correct = predictedMove === record.player;
  const confidence = Math.max(...forecast.probabilities);
  if (correct && confidence >= 0.62) {
    return `O modelo marcou ${MOVE_LABELS[predictedMove]} antes do clique. Um padrão pode explicar parte de uma escolha — não prova que ela estava escrita.`;
  }
  if (correct) {
    return `O palpite coincidiu com sua jogada. Coincidência, hábito ou pista? Uma rodada não decide qual.`;
  }
  if (confidence >= 0.62) {
    return `O modelo apostou em ${MOVE_LABELS[predictedMove]} com confiança alta. Você escolheu outra coisa. O erro também fica registrado.`;
  }
  return `O modelo apostou em ${MOVE_LABELS[predictedMove]}; você escolheu ${MOVE_LABELS[record.player]}. Prever não é saber — e o erro também ensina.`;
}

function renderProbabilities(probabilities) {
  probabilityList.replaceChildren();
  MOVES.forEach((move, index) => {
    const row = document.createElement('div');
    row.className = 'probability-row';
    const label = document.createElement('span');
    label.textContent = MOVE_LABELS[move];
    const track = document.createElement('span');
    track.className = 'probability-track';
    const fill = document.createElement('span');
    fill.style.width = percent(probabilities[index]);
    track.append(fill);
    const amount = document.createElement('strong');
    amount.textContent = percent(probabilities[index]);
    row.append(label, track, amount);
    probabilityList.append(row);
  });
}

function renderResult(record, forecast) {
  const guessedIndex = argmax(forecast.probabilities);
  const predictedMove = MOVES[guessedIndex];
  const neural = forecast.byExpert?.rede || [1 / 3, 1 / 3, 1 / 3];
  const neuralMove = MOVES[argmax(neural)];
  const wasRight = predictedMove === record.player;

  $('#player-reveal-icon').innerHTML = iconMarkup(record.player);
  $('#machine-reveal-icon').innerHTML = iconMarkup(record.ai);
  $('#player-reveal-name').textContent = MOVE_LABELS[record.player];
  $('#machine-reveal-name').textContent = MOVE_LABELS[record.ai];
  $('#prediction-name').textContent = MOVE_LABELS[predictedMove];
  $('#confidence-tag').textContent = `${percent(forecast.probabilities[guessedIndex])} estimado`;
  $('#prediction-footnote').textContent = `Rede neural sozinha: ${MOVE_LABELS[neuralMove]} (${percent(neural[argmax(neural)])}). Estimativa do modelo, não certeza sobre você.`;
  $('#reflection-text').textContent = resultReflection(record, forecast);
  $('#reflection-index').textContent = String(game.roundsPlayed).padStart(2, '0');
  resultBadge.textContent = outcomeLabel(record.outcome);
  resultBadge.dataset.outcome = record.outcome;
  $('#instruction').textContent = wasRight
    ? `O palpite foi ${MOVE_LABELS[predictedMove]}. Agora a rede precisa descobrir se foi padrão ou acaso.`
    : `Ela esperava ${MOVE_LABELS[predictedMove]}. Você escolheu ${MOVE_LABELS[record.player]}.`;
  renderProbabilities(forecast.probabilities);
  resultRegion.hidden = false;
}

function renderHistory() {
  historyList.replaceChildren();
  const visible = game.history.slice(-MAX_VISIBLE_HISTORY).reverse();
  if (!visible.length) {
    const empty = document.createElement('li');
    empty.className = 'history-empty';
    empty.textContent = 'A primeira escolha ainda está por vir.';
    historyList.append(empty);
    return;
  }

  visible.forEach((record, index) => {
    const item = document.createElement('li');
    item.className = 'history-item';
    const round = document.createElement('span');
    round.className = 'history-round';
    round.textContent = `#${String(game.roundsPlayed - index).padStart(2, '0')}`;
    const choices = document.createElement('span');
    choices.className = 'history-choices';
    choices.textContent = `${MOVE_LABELS[record.player]} `;
    const arrow = document.createElement('b');
    arrow.textContent = '→';
    const machine = document.createElement('span');
    machine.textContent = ` ${MOVE_LABELS[record.ai]}`;
    choices.append(arrow, machine);
    const result = document.createElement('span');
    result.className = 'history-outcome';
    result.dataset.outcome = record.outcome;
    result.textContent = record.outcome === 'win' ? 'SEU PONTO' : record.outcome === 'loss' ? 'PONTO DELA' : 'EMPATE';
    item.append(round, choices, result);
    historyList.append(item);
  });
}

function refreshDashboard() {
  updateScoreboard();
  renderObserverStats();
  renderHistory();
}

function resolveRound(playerMove) {
  if (roundLocked || !MOVES.includes(playerMove)) return;
  roundLocked = true;
  choiceButtons.forEach((button) => { button.disabled = true; });

  const forecast = {
    probabilities: [...pendingForecast.probabilities],
    byExpert: Object.fromEntries(Object.entries(pendingForecast.byExpert).map(([name, values]) => [name, [...values]])),
    confidence: pendingForecast.confidence,
    sampleSize: pendingForecast.sampleSize
  };
  const aiMove = MOVES[pendingMachineMove];
  const outcome = outcomeFor(playerMove, aiMove);
  const record = { player: playerMove, ai: aiMove, outcome, forecast };

  game.brain = observe(game.brain, game.history, playerMove, pendingForecast);
  game.history = trimHistory([...game.history, record]);
  game.scores[outcome] += 1;
  game.roundsPlayed += 1;

  renderResult(record, forecast);
  refreshDashboard();
  persist();

  pendingForecast = predict(game.history, game.brain);
  pendingMachineMove = chooseMachineMove(pendingForecast);
  window.setTimeout(() => {
    roundLocked = false;
    choiceButtons.forEach((button) => { button.disabled = false; });
  }, 340);
}

function resetMemory() {
  game = emptyState();
  pendingForecast = predict(game.history, game.brain);
  pendingMachineMove = chooseMachineMove(pendingForecast);
  roundLocked = false;
  choiceButtons.forEach((button) => { button.disabled = false; });
  resultRegion.hidden = true;
  $('#instruction').textContent = 'Memória apagada. A rede começa do zero — escolha sem tentar adivinhar o que ela espera.';
  persist();
  refreshDashboard();
}

function initialise() {
  document.querySelectorAll('[data-icon]').forEach((node) => {
    node.innerHTML = iconMarkup(node.dataset.icon);
  });

  choiceButtons.forEach((button) => {
    button.addEventListener('click', () => resolveRound(button.dataset.move));
  });

  document.addEventListener('keydown', (event) => {
    if (event.altKey || event.ctrlKey || event.metaKey || resetDialog.open) return;
    const keyMap = { '1': 'pedra', '2': 'papel', '3': 'tesoura' };
    const move = keyMap[event.key];
    if (move) {
      event.preventDefault();
      resolveRound(move);
    }
  });

  $('#erase-memory').addEventListener('click', () => resetDialog.showModal());
  $('#cancel-reset').addEventListener('click', () => resetDialog.close());
  $('#confirm-reset').addEventListener('click', () => {
    resetMemory();
    resetDialog.close();
  });
  resetDialog.addEventListener('click', (event) => {
    if (event.target === resetDialog) resetDialog.close();
  });

  refreshDashboard();
  if (!storageAvailable) {
    $('#sample-note').textContent = 'O armazenamento local está indisponível neste navegador; a partida continua, mas não será salva.';
  }
}

initialise();
