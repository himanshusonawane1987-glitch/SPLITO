export type CalculatorOperator = '+' | '-' | '*' | '/';

export interface PercentOperandToken {
  type: 'percent';
  value: number;
}

export type ExpressionToken = number | CalculatorOperator | PercentOperandToken;

export interface RepeatOperation {
  operator: CalculatorOperator;
  operand: number;
}

export interface CalculatorState {
  currentEntry: string;
  tokens: ExpressionToken[];
  expressionDisplay: string;
  justEvaluated: boolean;
  evaluatedValue: number | null;
  lastOperation: RepeatOperation | null;
  error: string | null;
}

export type EvaluationResult =
  | {
      ok: true;
      value: number;
      lastOperation: RepeatOperation | null;
    }
  | {
      ok: false;
      error: string;
    };

export const MAX_INPUT_DIGITS = 12;
export const DIVIDE_BY_ZERO_ERROR = "Can't divide by 0";
export const INVALID_EXPRESSION_ERROR = 'Invalid expression';

const OPERATOR_SYMBOLS: Record<CalculatorOperator, string> = {
  '+': '+',
  '-': '−',
  '*': '×',
  '/': '÷'
};

export function isCalculatorOperator(token: unknown): token is CalculatorOperator {
  return token === '+' || token === '-' || token === '*' || token === '/';
}

export function isPercentToken(token: unknown): token is PercentOperandToken {
  return (
    typeof token === 'object' &&
    token !== null &&
    (token as PercentOperandToken).type === 'percent' &&
    typeof (token as PercentOperandToken).value === 'number'
  );
}

export function getOperatorSymbol(op: CalculatorOperator): string {
  return OPERATOR_SYMBOLS[op];
}

export function getPrecedence(op: CalculatorOperator): number {
  return op === '*' || op === '/' ? 2 : 1;
}

/**
 * Normalizes floating-point representation artefacts (e.g. 0.1 + 0.2 -> 0.3)
 * using 12 significant digits, collapsing -0 to 0.
 */
export function normalizeFloat(value: number): number {
  if (!Number.isFinite(value)) return value;
  if (Object.is(value, -0) || value === 0) return 0;
  const rounded = Number(value.toPrecision(12));
  return Object.is(rounded, -0) || rounded === 0 ? 0 : rounded;
}

/**
 * Formats a finite numeric result without horizontal overflow:
 * - Uses normal decimal notation when it fits within 12 characters
 * - Uses exponential notation with 6 decimal places when large/tiny or integer > 12 chars
 */
export function formatCalculatorResult(value: number): string {
  if (!Number.isFinite(value)) {
    return INVALID_EXPRESSION_ERROR;
  }

  const normalized = normalizeFloat(value);
  if (normalized === 0) return '0';

  const raw = String(normalized);
  const abs = Math.abs(normalized);

  if (raw.includes('e') || raw.includes('E') || abs >= 1e12 || abs < 1e-6) {
    return normalized.toExponential(6);
  }

  if (raw.length <= 12) {
    return raw;
  }

  // Fit fractional decimals within 12 characters cleanly without scientific notation
  const [intPart] = raw.split('.');
  const remainingDecimals = 12 - intPart.length - 1;
  if (remainingDecimals <= 0) {
    return normalized.toExponential(6);
  }

  const fitted = Number(normalized.toFixed(remainingDecimals));
  const fittedStr = String(Object.is(fitted, -0) ? 0 : fitted);
  return fittedStr.length <= 12 ? fittedStr : normalized.toExponential(6);
}

/**
 * Collapses unnecessary leading zeros in a numeric string (e.g. 0005 -> 5, 000.5 -> 0.5).
 */
export function normalizeNumericEntry(raw: string): string {
  if (raw === '' || raw === '-') return raw;
  const isNegative = raw.startsWith('-');
  const unsigned = isNegative ? raw.slice(1) : raw;

  if (unsigned.includes('.')) {
    const [intPart, decPart] = unsigned.split('.');
    const cleanInt = intPart.replace(/^0+(?=\d)/, '') || '0';
    return `${isNegative ? '-' : ''}${cleanInt}.${decPart}`;
  }

  const cleanInt = unsigned.replace(/^0+(?=\d)/, '') || '0';
  return `${isNegative ? '-' : ''}${cleanInt}`;
}

export function countDigits(entry: string): number {
  return entry.replace(/[^0-9]/g, '').length;
}

function applyBinaryOp(
  left: number,
  right: number,
  operator: CalculatorOperator
): { ok: true; value: number } | { ok: false; error: string } {
  if (!Number.isFinite(left) || !Number.isFinite(right)) {
    return { ok: false, error: INVALID_EXPRESSION_ERROR };
  }

  let result: number;
  switch (operator) {
    case '+':
      result = left + right;
      break;
    case '-':
      result = left - right;
      break;
    case '*':
      result = left * right;
      break;
    case '/':
      if (right === 0) {
        return { ok: false, error: DIVIDE_BY_ZERO_ERROR };
      }
      result = left / right;
      break;
  }

  if (!Number.isFinite(result) || Number.isNaN(result)) {
    return { ok: false, error: INVALID_EXPRESSION_ERROR };
  }

  return { ok: true, value: normalizeFloat(result) };
}

/**
 * Evaluates a validated token stream using shunting-yard operator precedence
 * and bill-style percentage rules.
 */
export function evaluateTokens(tokens: ExpressionToken[]): EvaluationResult {
  if (!Array.isArray(tokens) || tokens.length === 0) {
    return { ok: false, error: INVALID_EXPRESSION_ERROR };
  }

  const valueStack: number[] = [];
  const opStack: CalculatorOperator[] = [];
  let expectOperand = true;
  let lastOp: RepeatOperation | null = null;

  const popAndApply = (): { ok: true } | { ok: false; error: string } => {
    const op = opStack.pop();
    const right = valueStack.pop();
    const left = valueStack.pop();
    if (!op || left === undefined || right === undefined) {
      return { ok: false, error: INVALID_EXPRESSION_ERROR };
    }
    const applied = applyBinaryOp(left, right, op);
    if (!applied.ok) {
      return applied;
    }
    valueStack.push(applied.value);
    lastOp = { operator: op, operand: right };
    return { ok: true };
  };

  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i];

    if (typeof token === 'number') {
      if (!expectOperand || !Number.isFinite(token) || Number.isNaN(token)) {
        return { ok: false, error: INVALID_EXPRESSION_ERROR };
      }
      valueStack.push(normalizeFloat(token));
      expectOperand = false;
      continue;
    }

    if (isPercentToken(token)) {
      if (!expectOperand || !Number.isFinite(token.value) || Number.isNaN(token.value)) {
        return { ok: false, error: INVALID_EXPRESSION_ERROR };
      }

      const nextToken = tokens[i + 1];
      const nextIsHigherPrec = isCalculatorOperator(nextToken) && getPrecedence(nextToken) > 1;
      const topOp = opStack[opStack.length - 1];

      let resolvedValue: number;
      if (topOp && (topOp === '+' || topOp === '-') && !nextIsHigherPrec && valueStack.length > 0) {
        // Bill-style addition/subtraction percentage: A ± B% => A ± (A * B / 100)
        const base = valueStack[valueStack.length - 1];
        resolvedValue = normalizeFloat((base * token.value) / 100);
      } else {
        // Multiplication, division, standalone, or higher-precedence binding: B / 100
        resolvedValue = normalizeFloat(token.value / 100);
      }

      valueStack.push(resolvedValue);
      expectOperand = false;
      continue;
    }

    if (isCalculatorOperator(token)) {
      if (expectOperand) {
        return { ok: false, error: INVALID_EXPRESSION_ERROR };
      }

      const incomingPrecedence = getPrecedence(token);
      while (opStack.length > 0 && getPrecedence(opStack[opStack.length - 1]) >= incomingPrecedence) {
        const step = popAndApply();
        if (!step.ok) {
          return step;
        }
      }
      opStack.push(token);
      expectOperand = true;
      continue;
    }

    return { ok: false, error: INVALID_EXPRESSION_ERROR };
  }

  if (expectOperand) {
    return { ok: false, error: INVALID_EXPRESSION_ERROR };
  }

  while (opStack.length > 0) {
    const step = popAndApply();
    if (!step.ok) {
      return step;
    }
  }

  if (valueStack.length !== 1 || !Number.isFinite(valueStack[0]) || Number.isNaN(valueStack[0])) {
    return { ok: false, error: INVALID_EXPRESSION_ERROR };
  }

  return {
    ok: true,
    value: normalizeFloat(valueStack[0]),
    lastOperation: lastOp
  };
}

/**
 * Tokenizes a human-readable arithmetic expression string (supporting +, -, −, *, ×, /, ÷, %)
 * via deterministic character scanning.
 */
export function tokenizeExpression(expression: string): ExpressionToken[] | null {
  const trimmed = expression.trim();
  if (!trimmed) return null;

  const normalizedChars = trimmed
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/−/g, '-');

  const tokens: ExpressionToken[] = [];
  let index = 0;
  let expectOperand = true;

  while (index < normalizedChars.length) {
    const ch = normalizedChars[index];
    if (ch === ' ' || ch === '\t' || ch === '\n') {
      index++;
      continue;
    }

    const canStartNumber =
      expectOperand &&
      ((ch >= '0' && ch <= '9') ||
        ch === '.' ||
        (ch === '-' && index + 1 < normalizedChars.length && ((normalizedChars[index + 1] >= '0' && normalizedChars[index + 1] <= '9') || normalizedChars[index + 1] === '.')));

    if (canStartNumber) {
      let numStr = '';
      if (ch === '-') {
        numStr += '-';
        index++;
      }
      let dotCount = 0;
      let digitCount = 0;
      while (index < normalizedChars.length) {
        const c = normalizedChars[index];
        if (c >= '0' && c <= '9') {
          numStr += c;
          digitCount++;
          index++;
        } else if (c === '.') {
          dotCount++;
          if (dotCount > 1) return null;
          numStr += c;
          index++;
        } else {
          break;
        }
      }

      if (digitCount === 0) return null;
      const parsed = Number(numStr);
      if (!Number.isFinite(parsed) || Number.isNaN(parsed)) return null;

      // Optional whitespace before trailing %
      let lookahead = index;
      while (lookahead < normalizedChars.length && normalizedChars[lookahead] === ' ') {
        lookahead++;
      }
      if (normalizedChars[lookahead] === '%') {
        tokens.push({ type: 'percent', value: normalizeFloat(parsed) });
        index = lookahead + 1;
      } else {
        tokens.push(normalizeFloat(parsed));
      }

      expectOperand = false;
      continue;
    }

    if (!expectOperand && (ch === '+' || ch === '-' || ch === '*' || ch === '/')) {
      tokens.push(ch);
      expectOperand = true;
      index++;
      continue;
    }

    return null;
  }

  return tokens.length > 0 && !expectOperand ? tokens : null;
}

export function evaluateExpressionString(expression: string): EvaluationResult {
  const tokens = tokenizeExpression(expression);
  if (!tokens) {
    return { ok: false, error: INVALID_EXPRESSION_ERROR };
  }
  return evaluateTokens(tokens);
}

export function createInitialCalculatorState(): CalculatorState {
  return {
    currentEntry: '',
    tokens: [],
    expressionDisplay: '',
    justEvaluated: false,
    evaluatedValue: null,
    lastOperation: null,
    error: null
  };
}

function formatTokenList(tokens: ExpressionToken[]): string {
  return tokens
    .map((tok) => {
      if (isCalculatorOperator(tok)) return getOperatorSymbol(tok);
      if (isPercentToken(tok)) return `${formatCalculatorResult(tok.value)}%`;
      return formatCalculatorResult(tok);
    })
    .join(' ');
}

function getNumericEntryValue(state: CalculatorState): number | null {
  if (state.justEvaluated && state.evaluatedValue !== null) {
    return state.evaluatedValue;
  }
  if (state.currentEntry === '' || state.currentEntry === '-') {
    return null;
  }
  const parsed = Number(state.currentEntry);
  return Number.isFinite(parsed) ? parsed : null;
}

export function getDisplayValue(state: CalculatorState): string {
  if (state.error) return state.error;

  if (state.justEvaluated && state.evaluatedValue !== null) {
    return formatCalculatorResult(state.evaluatedValue);
  }

  if (state.currentEntry !== '') {
    return state.currentEntry;
  }

  for (let i = state.tokens.length - 1; i >= 0; i--) {
    const tok = state.tokens[i];
    if (typeof tok === 'number') {
      return formatCalculatorResult(tok);
    }
  }

  return '0';
}

export function pressClear(): CalculatorState {
  return createInitialCalculatorState();
}

export function pressDigit(state: CalculatorState, digit: string): CalculatorState {
  if (!/^[0-9]$/.test(digit)) return state;

  if (state.error || state.justEvaluated) {
    return {
      ...createInitialCalculatorState(),
      currentEntry: digit
    };
  }

  if (countDigits(state.currentEntry) >= MAX_INPUT_DIGITS) {
    return state;
  }

  let nextEntry: string;
  if (state.currentEntry === '' || state.currentEntry === '0') {
    nextEntry = digit;
  } else if (state.currentEntry === '-0') {
    nextEntry = digit === '0' ? '-0' : `-${digit}`;
  } else {
    nextEntry = normalizeNumericEntry(`${state.currentEntry}${digit}`);
  }

  return {
    ...state,
    currentEntry: nextEntry,
    lastOperation: null
  };
}

export function pressDecimal(state: CalculatorState): CalculatorState {
  if (state.error || state.justEvaluated) {
    return {
      ...createInitialCalculatorState(),
      currentEntry: '0.'
    };
  }

  if (state.currentEntry.includes('.')) {
    return state;
  }

  const nextEntry =
    state.currentEntry === ''
      ? '0.'
      : state.currentEntry === '-'
      ? '-0.'
      : `${state.currentEntry}.`;

  return {
    ...state,
    currentEntry: nextEntry,
    lastOperation: null
  };
}

export function pressBackspace(state: CalculatorState): CalculatorState {
  if (state.error) return state;

  if (state.justEvaluated) {
    const baseStr = state.evaluatedValue !== null ? formatCalculatorResult(state.evaluatedValue) : state.currentEntry;
    if (!baseStr || baseStr.includes('e') || baseStr.length <= 1 || (baseStr.startsWith('-') && baseStr.length <= 2)) {
      return createInitialCalculatorState();
    }
    return {
      ...createInitialCalculatorState(),
      currentEntry: baseStr.slice(0, -1)
    };
  }

  if (state.currentEntry === '') {
    // Do not delete completed previous operands or operators
    return state;
  }

  if (state.currentEntry.length <= 1 || (state.currentEntry.startsWith('-') && state.currentEntry.length <= 2)) {
    return {
      ...state,
      currentEntry: ''
    };
  }

  return {
    ...state,
    currentEntry: state.currentEntry.slice(0, -1)
  };
}

export function pressToggleSign(state: CalculatorState): CalculatorState {
  if (state.error) return state;

  if (state.justEvaluated && state.evaluatedValue !== null) {
    if (state.evaluatedValue === 0) return state;
    const negated = normalizeFloat(-state.evaluatedValue);
    return {
      ...state,
      evaluatedValue: negated,
      currentEntry: formatCalculatorResult(negated)
    };
  }

  if (state.currentEntry === '') {
    return state;
  }

  const numeric = Number(state.currentEntry);
  if (Number.isNaN(numeric) || numeric === 0) {
    return {
      ...state,
      currentEntry: state.currentEntry.startsWith('-') ? state.currentEntry.slice(1) : state.currentEntry
    };
  }

  const nextEntry = state.currentEntry.startsWith('-')
    ? state.currentEntry.slice(1)
    : `-${state.currentEntry}`;

  return {
    ...state,
    currentEntry: nextEntry
  };
}

export function pressOperator(state: CalculatorState, operator: CalculatorOperator): CalculatorState {
  if (state.error) return state;

  if (state.justEvaluated) {
    const baseVal = state.evaluatedValue ?? (state.currentEntry ? Number(state.currentEntry) : 0);
    const nextTokens: ExpressionToken[] = [normalizeFloat(baseVal), operator];
    return {
      currentEntry: '',
      tokens: nextTokens,
      expressionDisplay: formatTokenList(nextTokens),
      justEvaluated: false,
      evaluatedValue: null,
      lastOperation: null,
      error: null
    };
  }

  // Replace trailing operator when user taps consecutive operators (e.g. 5 + × 2)
  if (state.currentEntry === '' && state.tokens.length > 0 && isCalculatorOperator(state.tokens[state.tokens.length - 1])) {
    const nextTokens: ExpressionToken[] = [...state.tokens.slice(0, -1), operator];
    return {
      ...state,
      tokens: nextTokens,
      expressionDisplay: formatTokenList(nextTokens),
      lastOperation: null
    };
  }

  const entryValue = getNumericEntryValue(state);
  const leftNumber = entryValue !== null ? normalizeFloat(entryValue) : 0;
  const nextTokens: ExpressionToken[] = [...state.tokens, leftNumber, operator];

  return {
    currentEntry: '',
    tokens: nextTokens,
    expressionDisplay: formatTokenList(nextTokens),
    justEvaluated: false,
    evaluatedValue: null,
    lastOperation: null,
    error: null
  };
}

export function pressPercent(state: CalculatorState): CalculatorState {
  if (state.error) return state;

  const entryValue = getNumericEntryValue(state);
  if (entryValue === null) {
    return state;
  }

  const b = normalizeFloat(entryValue);

  // Standalone percentage (no pending operator in tokens)
  if (state.tokens.length === 0) {
    const standaloneResult = normalizeFloat(b / 100);
    return {
      currentEntry: formatCalculatorResult(standaloneResult),
      tokens: [],
      expressionDisplay: `${formatCalculatorResult(b)}% =`,
      justEvaluated: true,
      evaluatedValue: standaloneResult,
      lastOperation: null,
      error: null
    };
  }

  const lastToken = state.tokens[state.tokens.length - 1];
  if (!isCalculatorOperator(lastToken)) {
    return state;
  }

  let resolvedPercentValue: number;
  if (lastToken === '+' || lastToken === '-') {
    const prefixEval = evaluateTokens(state.tokens.slice(0, -1));
    if (!prefixEval.ok) {
      return {
        ...createInitialCalculatorState(),
        error: prefixEval.error
      };
    }
    resolvedPercentValue = normalizeFloat((prefixEval.value * b) / 100);
  } else {
    resolvedPercentValue = normalizeFloat(b / 100);
  }

  return {
    ...state,
    currentEntry: String(resolvedPercentValue),
    expressionDisplay: `${formatTokenList(state.tokens)} ${formatCalculatorResult(b)}%`,
    justEvaluated: false,
    evaluatedValue: null,
    lastOperation: null
  };
}

export function pressEquals(state: CalculatorState): CalculatorState {
  if (state.error) return state;

  // Repeat-equals for +, -, *, /
  if (state.justEvaluated) {
    if (!state.lastOperation) {
      return state;
    }
    const left = state.evaluatedValue ?? 0;
    const { operator, operand } = state.lastOperation;
    const repeatTokens: ExpressionToken[] = [left, operator, operand];
    const evalResult = evaluateTokens(repeatTokens);
    if (!evalResult.ok) {
      return {
        ...createInitialCalculatorState(),
        error: evalResult.error,
        expressionDisplay: `${formatTokenList(repeatTokens)} =`
      };
    }

    return {
      currentEntry: formatCalculatorResult(evalResult.value),
      tokens: [],
      expressionDisplay: `${formatTokenList(repeatTokens)} =`,
      justEvaluated: true,
      evaluatedValue: evalResult.value,
      lastOperation: state.lastOperation,
      error: null
    };
  }

  const entryValue = getNumericEntryValue(state);

  // Empty expression followed by '=' remains in initial state
  if (state.tokens.length === 0 && entryValue === null) {
    return state;
  }

  // Single number without operator: finalize display cleanly
  if (state.tokens.length === 0 && entryValue !== null) {
    const normalized = normalizeFloat(entryValue);
    return {
      currentEntry: formatCalculatorResult(normalized),
      tokens: [],
      expressionDisplay: `${formatCalculatorResult(normalized)} =`,
      justEvaluated: true,
      evaluatedValue: normalized,
      lastOperation: null,
      error: null
    };
  }

  // Incomplete expression (trailing operator with no right operand):
  // Evaluate the complete left-hand tokens using the available operand(s)
  // and clear lastOperation so an incomplete operation is never repeated.
  if (entryValue === null && isCalculatorOperator(state.tokens[state.tokens.length - 1])) {
    const trimmedTokens = state.tokens.slice(0, -1);
    if (trimmedTokens.length === 0) {
      return createInitialCalculatorState();
    }
    const evalResult = evaluateTokens(trimmedTokens);
    if (!evalResult.ok) {
      return {
        ...createInitialCalculatorState(),
        error: evalResult.error,
        expressionDisplay: `${formatTokenList(trimmedTokens)} =`
      };
    }
    return {
      currentEntry: formatCalculatorResult(evalResult.value),
      tokens: [],
      expressionDisplay: `${formatTokenList(trimmedTokens)} =`,
      justEvaluated: true,
      evaluatedValue: evalResult.value,
      lastOperation: null,
      error: null
    };
  }

  const fullTokens: ExpressionToken[] = [...state.tokens, normalizeFloat(entryValue as number)];
  const evalResult = evaluateTokens(fullTokens);
  if (!evalResult.ok) {
    return {
      ...createInitialCalculatorState(),
      error: evalResult.error,
      expressionDisplay: `${formatTokenList(fullTokens)} =`
    };
  }

  return {
    currentEntry: formatCalculatorResult(evalResult.value),
    tokens: [],
    expressionDisplay: `${formatTokenList(fullTokens)} =`,
    justEvaluated: true,
    evaluatedValue: evalResult.value,
    lastOperation: evalResult.lastOperation,
    error: null
  };
}
