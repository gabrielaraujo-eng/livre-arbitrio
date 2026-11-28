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
} from './brain.js?v=dd7a982';

const STORAGE_KEY = 'a-proxima-jogada-v1';
const $ = (selector) => document.querySelector(selector);
const buttons = [...document.querySelectorAll('[data-move]')];
const result = $('#round-result');

function validRecord(record) {
  return record && MOVES.includes(record.player) && MOVES.includes(record.ai)
    && ['win', 'draw', 'loss'].includes(record.outcome);
}

function readState() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    if (!saved || saved.version !== 1) return freshState();
    const history = trimHistory(Array.isArray(saved.history) ? saved.history.filter(validRecord) : []);
    return {
      brain: sanitiseBrainState(saved.brain),
      history,
      scores: {
        win: Math.max(0, Number.parseInt(saved.scores?.win, 10) || 0),
        draw: Math.max(0, Number.parseInt(saved.scores?.draw, 10) || 0),
        loss: Math.max(0, Number.parseInt(saved.scores?.loss, 10) || 0)
      },
      rounds: Math.max(history.length, Number.parseInt(saved.roundsPlayed, 10) || 0)
    };
  } catch {
    return freshState();
  }
}

function freshState() {
  return { brain: createBrainState(), history: [], scores: { win: 0, draw: 0, loss: 0 }, rounds: 0 };
}

let game = readState();
let forecast = predict(game.history, game.brain);
let machineMove = MOVES[chooseMachineMove(forecast)];
let locked = false;
let unlockTimer = null;

function save() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({
      version: 1,
      brain: game.brain,
      history: game.history,
      scores: game.scores,
      roundsPlayed: game.rounds
    }));
  } catch {
    // A partida continua disponível mesmo se o navegador bloquear armazenamento local.
  }
}

function argmax(values) {
  let best = 0;
  for (let index = 1; index < values.length; index += 1) {
    if (values[index] > values[best]) best = index;
  }
  return best;
}

function renderProgress() {
  $('#score-player').textContent = String(game.scores.win);
  $('#score-machine').textContent = String(game.scores.loss);
  $('#round-number').textContent = String(game.rounds + 1).padStart(2, '0');
  $('#model-status').textContent = game.rounds === 0
    ? 'Primeira rodada'
    : game.rounds < 4 ? 'Ainda estou aprendendo' : `${game.rounds} jogadas observadas`;
}

function showRound(playerMove) {
  if (locked || !MOVES.includes(playerMove)) return;
  locked = true;
  buttons.forEach((button) => { button.disabled = true; });

  const savedForecast = {
    probabilities: [...forecast.probabilities],
    byExpert: Object.fromEntries(Object.entries(forecast.byExpert).map(([name, values]) => [name, [...values]])),
    confidence: forecast.confidence,
    sampleSize: forecast.sampleSize
  };
  const aiMove = machineMove;
  const outcome = outcomeFor(playerMove, aiMove);
  const record = { player: playerMove, ai: aiMove, outcome, forecast: savedForecast };

  game.brain = observe(game.brain, game.history, playerMove, forecast);
  game.history = trimHistory([...game.history, record]);
  game.scores[outcome] += 1;
  game.rounds += 1;

  const predictedMove = MOVES[argmax(savedForecast.probabilities)];
  const predictedPercent = Math.round(savedForecast.probabilities[argmax(savedForecast.probabilities)] * 100);
  const correct = predictedMove === playerMove;

  renderProgress();

  buttons.forEach((button) => {
    const isPlayer = button.dataset.move === playerMove;
    const isMachine = button.dataset.move === aiMove;
    button.dataset.player = String(isPlayer);
    button.dataset.machine = String(isMachine);
    button.querySelector('.flag-player').classList.toggle('is-visible', isPlayer);
    button.querySelector('.flag-machine').classList.toggle('is-visible', isMachine);
  });

  const title = $('#result-title');
  title.dataset.outcome = outcome;
  title.textContent = outcome === 'win' ? 'Você venceu.' : outcome === 'loss' ? 'A IA venceu.' : 'Empate.';
  $('#result-detail').textContent = correct
    ? `Ela apostou em ${MOVE_LABELS[predictedMove]} (${predictedPercent}%) — e acertou. Você escolheu ${MOVE_LABELS[playerMove]}.`
    : `Ela apostou em ${MOVE_LABELS[predictedMove]} (${predictedPercent}%). Você escolheu ${MOVE_LABELS[playerMove]}.`;
  $('#reflection').textContent = correct
    ? 'Coincidência, hábito — ou escolha?'
    : 'Ela errou. Sua próxima escolha já pode ser outra.';
  result.hidden = false;
  requestAnimationFrame(() => {
    const bounds = result.getBoundingClientRect();
    if (bounds.bottom > window.innerHeight || bounds.top < 0) {
      result.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  });

  save();
  forecast = predict(game.history, game.brain);
  machineMove = MOVES[chooseMachineMove(forecast)];

  unlockTimer = window.setTimeout(() => {
    locked = false;
    buttons.forEach((button) => { button.disabled = false; });
    unlockTimer = null;
  }, 300);
}

function resetGame() {
  window.clearTimeout(unlockTimer);
  unlockTimer = null;
  locked = false;
  game = freshState();
  forecast = predict(game.history, game.brain);
  machineMove = MOVES[chooseMachineMove(forecast)];

  buttons.forEach((button) => {
    button.disabled = false;
    delete button.dataset.player;
    delete button.dataset.machine;
    button.querySelector('.flag-player').classList.remove('is-visible');
    button.querySelector('.flag-machine').classList.remove('is-visible');
  });

  $('#result-title').removeAttribute('data-outcome');
  $('#result-title').textContent = '—';
  $('#result-detail').textContent = '';
  $('#reflection').textContent = 'Coincidência, hábito — ou escolha?';
  result.hidden = true;
  save();
  renderProgress();
}

buttons.forEach((button) => {
  button.addEventListener('click', () => showRound(button.dataset.move));
});
$('#reset-game').addEventListener('click', resetGame);

document.addEventListener('keydown', (event) => {
  if (event.altKey || event.ctrlKey || event.metaKey) return;
  const moveForKey = { '1': 'pedra', '2': 'papel', '3': 'tesoura' };
  const move = moveForKey[event.key];
  if (move) {
    event.preventDefault();
    showRound(move);
  }
});

renderProgress();
