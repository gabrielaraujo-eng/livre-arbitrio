export const MOVES = Object.freeze(['pedra', 'papel', 'tesoura']);
export const MOVE_LABELS = Object.freeze({ pedra: 'Pedra', papel: 'Papel', tesoura: 'Tesoura' });

const MOVE_TO_INDEX = Object.freeze({ pedra: 0, papel: 1, tesoura: 2 });
const OUTCOME_TO_INDEX = Object.freeze({ win: 0, draw: 1, loss: 2 });
const EXPERT_NAMES = Object.freeze([
  'frequencia',
  'repeticao',
  'markov',
  'sequencias',
  'reacao',
  'resultado',
  'ciclo',
  'rede'
]);
const INPUTS = 45;
const HIDDEN = 16;
const WINDOW = 5;
const KEEP_HISTORY = 300;

const toIndex = (move) => Number.isInteger(move) ? move : MOVE_TO_INDEX[move] ?? -1;
const uniform = () => [1 / 3, 1 / 3, 1 / 3];
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

function normalise(values) {
  const safe = values.map((value) => Number.isFinite(value) && value > 0 ? value : 0);
  const total = safe.reduce((sum, value) => sum + value, 0);
  return total > 0 ? safe.map((value) => value / total) : uniform();
}

function softmax(values, temperature = 1) {
  const safeTemperature = Math.max(0.001, temperature);
  const max = Math.max(...values);
  const exponents = values.map((value) => Math.exp(clamp((value - max) / safeTemperature, -30, 0)));
  return normalise(exponents);
}

function blankCounts(prior = 0.85) {
  return [prior, prior, prior];
}

function indexOfRecord(record, key) {
  return record ? toIndex(record[key]) : -1;
}

function outcomeIndex(record) {
  return record ? OUTCOME_TO_INDEX[record.outcome] ?? -1 : -1;
}

function recentFrequency(history) {
  const counts = blankCounts(1.1);
  const lastIndex = history.length - 1;
  history.forEach((record, index) => {
    const move = indexOfRecord(record, 'player');
    if (move >= 0) counts[move] += Math.pow(0.955, lastIndex - index);
  });
  return normalise(counts);
}

function repeatExpert(history) {
  if (!history.length) return uniform();
  const lastMove = indexOfRecord(history.at(-1), 'player');
  if (lastMove < 0) return uniform();

  const counts = blankCounts(0.55);
  counts[lastMove] += 1.25;
  for (let index = 1; index < history.length; index += 1) {
    if (indexOfRecord(history[index - 1], 'player') === lastMove) {
      const next = indexOfRecord(history[index], 'player');
      if (next >= 0) counts[next] += 1;
    }
  }
  return normalise(counts);
}

function markovOrder(history, requestedOrder) {
  const last = history.slice(-requestedOrder).map((record) => indexOfRecord(record, 'player'));
  if (!last.length || last.some((move) => move < 0)) return uniform();

  for (let order = last.length; order >= 1; order -= 1) {
    const suffix = last.slice(-order);
    const counts = blankCounts(0.9);
    let matches = 0;
    for (let start = 0; start + order < history.length; start += 1) {
      let same = true;
      for (let offset = 0; offset < order; offset += 1) {
        if (indexOfRecord(history[start + offset], 'player') !== suffix[offset]) {
          same = false;
          break;
        }
      }
      if (!same) continue;
      const nextMove = indexOfRecord(history[start + order], 'player');
      if (nextMove < 0) continue;
      const age = history.length - (start + order);
      counts[nextMove] += Math.pow(0.985, age);
      matches += 1;
    }
    if (matches > 0) return normalise(counts);
  }
  return uniform();
}

function sequenceExpert(history) {
  if (history.length < 3) return uniform();
  const counts = blankCounts(1.0);
  let matches = 0;
  const maxOrder = Math.min(5, history.length - 1);

  for (let order = 2; order <= maxOrder; order += 1) {
    const suffix = history.slice(-order).map((record) => indexOfRecord(record, 'player'));
    if (suffix.some((move) => move < 0)) continue;
    const lengthWeight = Math.pow(1.16, order - 2);
    for (let start = 0; start + order < history.length; start += 1) {
      let same = true;
      for (let offset = 0; offset < order; offset += 1) {
        if (indexOfRecord(history[start + offset], 'player') !== suffix[offset]) {
          same = false;
          break;
        }
      }
      if (!same) continue;
      const nextMove = indexOfRecord(history[start + order], 'player');
      if (nextMove < 0) continue;
      const age = history.length - (start + order);
      counts[nextMove] += lengthWeight * Math.pow(0.982, age);
      matches += 1;
    }
  }
  return matches ? normalise(counts) : uniform();
}

function stateKey(record) {
  if (!record) return '';
  return [record.player, record.ai, record.outcome].join('|');
}

function reactionExpert(history) {
  if (history.length < 2) return uniform();
  const currentKey = stateKey(history.at(-1));
  const counts = blankCounts(0.95);
  let matches = 0;
  for (let index = 1; index < history.length; index += 1) {
    if (stateKey(history[index - 1]) !== currentKey) continue;
    const nextMove = indexOfRecord(history[index], 'player');
    if (nextMove >= 0) {
      counts[nextMove] += 1;
      matches += 1;
    }
  }
  return matches ? normalise(counts) : uniform();
}

function outcomeExpert(history) {
  if (!history.length) return uniform();
  const last = history.at(-1);
  const lastPlayer = indexOfRecord(last, 'player');
  const lastMachine = indexOfRecord(last, 'ai');
  const counts = blankCounts(0.65);
  if (lastPlayer >= 0 && last.outcome === 'win') counts[lastPlayer] += 1.0;
  if (lastMachine >= 0 && last.outcome === 'loss') counts[(lastMachine + 1) % 3] += 1.15;
  if (lastPlayer >= 0 && last.outcome === 'draw') counts[(lastPlayer + 2) % 3] += 0.45;

  let matched = false;
  for (let index = 1; index < history.length; index += 1) {
    if (history[index - 1].outcome !== last.outcome) continue;
    const nextMove = indexOfRecord(history[index], 'player');
    if (nextMove >= 0) {
      counts[nextMove] += 0.8;
      matched = true;
    }
  }
  return normalise(counts);
}

function cycleExpert(history) {
  if (history.length < 4) return uniform();
  const counts = blankCounts(0.7);
  let evidence = 0;
  const maxPeriod = Math.min(4, Math.floor(history.length / 2));

  for (let period = 1; period <= maxPeriod; period += 1) {
    const comparisons = Math.min(8, history.length - period);
    let matches = 0;
    for (let offset = 0; offset < comparisons; offset += 1) {
      const recent = indexOfRecord(history[history.length - 1 - offset], 'player');
      const repeated = indexOfRecord(history[history.length - 1 - offset - period], 'player');
      if (recent >= 0 && recent === repeated) matches += 1;
    }
    if (comparisons < 3 || matches / comparisons < 0.66) continue;
    const forecastMove = indexOfRecord(history[history.length - period], 'player');
    if (forecastMove < 0) continue;
    const strength = (matches / comparisons) * Math.sqrt(comparisons) / period;
    counts[forecastMove] += strength;
    evidence += strength;
  }
  return evidence > 0 ? normalise(counts) : uniform();
}

function createNetwork() {
  const inputScale = Math.sqrt(6 / (INPUTS + HIDDEN));
  const outputScale = Math.sqrt(6 / (HIDDEN + 3));
  return {
    inputWeights: Array.from({ length: INPUTS * HIDDEN }, () => (Math.random() * 2 - 1) * inputScale),
    hiddenBias: Array(HIDDEN).fill(0),
    outputWeights: Array.from({ length: HIDDEN * 3 }, () => (Math.random() * 2 - 1) * outputScale),
    outputBias: [0, 0, 0]
  };
}

function validNetwork(network) {
  return network
    && Array.isArray(network.inputWeights) && network.inputWeights.length === INPUTS * HIDDEN
    && Array.isArray(network.hiddenBias) && network.hiddenBias.length === HIDDEN
    && Array.isArray(network.outputWeights) && network.outputWeights.length === HIDDEN * 3
    && Array.isArray(network.outputBias) && network.outputBias.length === 3
    && [...network.inputWeights, ...network.hiddenBias, ...network.outputWeights, ...network.outputBias]
      .every(Number.isFinite);
}

function encodeHistory(history) {
  const input = Array(INPUTS).fill(0);
  const first = Math.max(0, history.length - WINDOW);
  const records = history.slice(first);
  const leftPadding = WINDOW - records.length;

  records.forEach((record, index) => {
    const offset = (leftPadding + index) * 9;
    const player = indexOfRecord(record, 'player');
    const machine = indexOfRecord(record, 'ai');
    const outcome = outcomeIndex(record);
    if (player >= 0) input[offset + player] = 1;
    if (machine >= 0) input[offset + 3 + machine] = 1;
    if (outcome >= 0) input[offset + 6 + outcome] = 1;
  });
  return input;
}

function forward(network, input) {
  const hidden = Array(HIDDEN).fill(0);
  for (let unit = 0; unit < HIDDEN; unit += 1) {
    let sum = network.hiddenBias[unit];
    for (let feature = 0; feature < INPUTS; feature += 1) {
      sum += input[feature] * network.inputWeights[feature * HIDDEN + unit];
    }
    hidden[unit] = Math.tanh(sum);
  }

  const logits = Array(3).fill(0);
  for (let output = 0; output < 3; output += 1) {
    let sum = network.outputBias[output];
    for (let unit = 0; unit < HIDDEN; unit += 1) {
      sum += hidden[unit] * network.outputWeights[unit * 3 + output];
    }
    logits[output] = sum;
  }
  return { hidden, probabilities: softmax(logits, 1.12) };
}

function trainOne(network, input, target, learningRate) {
  const { hidden, probabilities } = forward(network, input);
  const outputGradient = [...probabilities];
  outputGradient[target] -= 1;

  const hiddenGradient = Array(HIDDEN).fill(0);
  for (let unit = 0; unit < HIDDEN; unit += 1) {
    let gradient = 0;
    for (let output = 0; output < 3; output += 1) {
      gradient += network.outputWeights[unit * 3 + output] * outputGradient[output];
    }
    hiddenGradient[unit] = gradient * (1 - hidden[unit] * hidden[unit]);
  }

  for (let unit = 0; unit < HIDDEN; unit += 1) {
    for (let output = 0; output < 3; output += 1) {
      const offset = unit * 3 + output;
      network.outputWeights[offset] -= learningRate * hidden[unit] * outputGradient[output];
    }
  }
  for (let output = 0; output < 3; output += 1) {
    network.outputBias[output] -= learningRate * outputGradient[output];
  }
  for (let feature = 0; feature < INPUTS; feature += 1) {
    if (input[feature] === 0) continue;
    for (let unit = 0; unit < HIDDEN; unit += 1) {
      const offset = feature * HIDDEN + unit;
      network.inputWeights[offset] -= learningRate * input[feature] * hiddenGradient[unit];
    }
  }
  for (let unit = 0; unit < HIDDEN; unit += 1) {
    network.hiddenBias[unit] -= learningRate * hiddenGradient[unit];
  }
}

export function createBrainState() {
  return {
    version: 1,
    network: createNetwork(),
    expertLogWeights: Object.fromEntries(EXPERT_NAMES.map((name) => [name, 0]))
  };
}

export function sanitiseBrainState(value) {
  if (!value || value.version !== 1 || !validNetwork(value.network)) return createBrainState();
  const weights = Object.fromEntries(EXPERT_NAMES.map((name) => {
    const stored = Number(value.expertLogWeights?.[name]);
    return [name, Number.isFinite(stored) ? clamp(stored, -16, 0) : 0];
  }));
  return { version: 1, network: value.network, expertLogWeights: weights };
}

export function predict(history, state) {
  const records = Array.isArray(history) ? history.slice(-KEEP_HISTORY) : [];
  const network = validNetwork(state?.network) ? state.network : createNetwork();
  const rawNeural = forward(network, encodeHistory(records)).probabilities;
  const neuralWarmup = clamp(records.length / 18, 0, 1);
  const neural = normalise(rawNeural.map((probability) => (
    probability * neuralWarmup + (1 / 3) * (1 - neuralWarmup)
  )));

  const byExpert = {
    frequencia: recentFrequency(records),
    repeticao: repeatExpert(records),
    markov: markovOrder(records, 3),
    sequencias: sequenceExpert(records),
    reacao: reactionExpert(records),
    resultado: outcomeExpert(records),
    ciclo: cycleExpert(records),
    rede: neural
  };

  const logWeights = state?.expertLogWeights ?? {};
  const maxLogWeight = Math.max(...EXPERT_NAMES.map((name) => Number(logWeights[name]) || 0));
  const expertWeights = EXPERT_NAMES.map((name) => Math.exp(clamp((Number(logWeights[name]) || 0) - maxLogWeight, -18, 0)));
  const totalWeight = expertWeights.reduce((sum, weight) => sum + weight, 0) || 1;
  const probabilities = [0, 0, 0];

  EXPERT_NAMES.forEach((name, expertIndex) => {
    const weight = expertWeights[expertIndex] / totalWeight;
    byExpert[name].forEach((probability, moveIndex) => {
      probabilities[moveIndex] += weight * probability;
    });
  });

  const normalised = normalise(probabilities);
  return {
    probabilities: normalised,
    byExpert,
    confidence: Math.max(...normalised),
    sampleSize: records.length
  };
}

export function observe(state, previousHistory, actualMove, previousForecast) {
  const nextState = sanitiseBrainState(state);
  const actualIndex = toIndex(actualMove);
  if (actualIndex < 0) return nextState;

  const forecastExperts = previousForecast?.byExpert;
  if (forecastExperts) {
    for (const name of EXPERT_NAMES) {
      const probability = Math.max(0.025, Number(forecastExperts[name]?.[actualIndex]) || 0.025);
      const current = Number(nextState.expertLogWeights[name]) || 0;
      nextState.expertLogWeights[name] = clamp(current - 0.20 * -Math.log(probability), -16, 0);
    }
    const highest = Math.max(...Object.values(nextState.expertLogWeights));
    for (const name of EXPERT_NAMES) nextState.expertLogWeights[name] -= highest;
  }

  const records = Array.isArray(previousHistory) ? previousHistory.slice(-KEEP_HISTORY) : [];
  const start = Math.max(0, records.length - 64);
  const examples = [];
  for (let index = start; index < records.length; index += 1) {
    const target = indexOfRecord(records[index], 'player');
    if (target >= 0) examples.push({ input: encodeHistory(records.slice(0, index)), target });
  }
  examples.push({ input: encodeHistory(records), target: actualIndex });

  const learningRate = 0.024 / Math.sqrt(1 + records.length / 100);
  for (const example of examples) {
    trainOne(nextState.network, example.input, example.target, learningRate);
  }
  return nextState;
}

export function chooseMachineMove(prediction) {
  const probabilities = normalise(prediction?.probabilities ?? uniform());
  const confidence = Math.max(...probabilities);
  const expectedValue = [
    probabilities[2] - probabilities[1],
    probabilities[0] - probabilities[2],
    probabilities[1] - probabilities[0]
  ];
  const temperature = 0.24 + (1 - confidence) * 0.55;
  const exploit = softmax(expectedValue, temperature);
  const uniformMix = clamp(0.16 + 0.50 * (1 - confidence), 0.20, 0.62);
  const strategy = normalise(exploit.map((probability) => (
    probability * (1 - uniformMix) + (uniformMix / 3)
  )));

  let draw = Math.random();
  for (let move = 0; move < strategy.length; move += 1) {
    draw -= strategy[move];
    if (draw <= 0) return move;
  }
  return 2;
}

export function outcomeFor(playerMove, machineMove) {
  const player = toIndex(playerMove);
  const machine = toIndex(machineMove);
  if (player < 0 || machine < 0) throw new Error('Jogada inválida.');
  if (player === machine) return 'draw';
  return (player - machine + 3) % 3 === 1 ? 'win' : 'loss';
}

export function counterMove(move) {
  const index = toIndex(move);
  return index < 0 ? 0 : (index + 1) % 3;
}

export function moveIndex(move) {
  return toIndex(move);
}

export function trimHistory(history) {
  return Array.isArray(history) ? history.slice(-KEEP_HISTORY) : [];
}
