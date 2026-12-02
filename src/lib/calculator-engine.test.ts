import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import {
  DIVIDE_BY_ZERO_ERROR,
  INVALID_EXPRESSION_ERROR,
  MAX_INPUT_DIGITS,
  createInitialCalculatorState,
  evaluateExpressionString,
  evaluateTokens,
  formatCalculatorResult,
  getDisplayValue,
  pressBackspace,
  pressClear,
  pressDecimal,
  pressDigit,
  pressEquals,
  pressOperator,
  pressPercent,
  pressToggleSign,
  type CalculatorState
} from './calculator-engine.ts';
import { reduceCalculatorState } from '../components/CalculatorModal.tsx';

function enterDigits(state: CalculatorState, digits: string): CalculatorState {
  let next = state;
  for (const ch of digits) {
    if (ch === '.') {
      next = pressDecimal(next);
    } else {
      next = pressDigit(next, ch);
    }
  }
  return next;
}

describe('SPLITO In-App Standard Calculator Engine (C01–C25)', () => {
  it('C01 Addition: 5 + 3 = 8', () => {
    let s = createInitialCalculatorState();
    s = pressDigit(s, '5');
    s = pressOperator(s, '+');
    s = pressDigit(s, '3');
    s = pressEquals(s);
    assert.equal(getDisplayValue(s), '8');
  });

  it('C02 Subtraction: 9 - 4 = 5', () => {
    let s = createInitialCalculatorState();
    s = pressDigit(s, '9');
    s = pressOperator(s, '-');
    s = pressDigit(s, '4');
    s = pressEquals(s);
    assert.equal(getDisplayValue(s), '5');
  });

  it('C03 Multiplication: 6 × 7 = 42', () => {
    let s = createInitialCalculatorState();
    s = pressDigit(s, '6');
    s = pressOperator(s, '*');
    s = pressDigit(s, '7');
    s = pressEquals(s);
    assert.equal(getDisplayValue(s), '42');
  });

  it('C04 Division: 20 ÷ 4 = 5', () => {
    let s = createInitialCalculatorState();
    s = enterDigits(s, '20');
    s = pressOperator(s, '/');
    s = pressDigit(s, '4');
    s = pressEquals(s);
    assert.equal(getDisplayValue(s), '5');
  });

  it('C05 Operator precedence: 2 + 3 × 4 = 14 (and compound precedence cases)', () => {
    let s = createInitialCalculatorState();
    s = pressDigit(s, '2');
    s = pressOperator(s, '+');
    s = pressDigit(s, '3');
    s = pressOperator(s, '*');
    s = pressDigit(s, '4');
    s = pressEquals(s);
    assert.equal(getDisplayValue(s), '14');

    const r1 = evaluateExpressionString('10 + 2 * 5');
    assert.equal(r1.ok, true);
    if (r1.ok) assert.equal(r1.value, 20);

    const r2 = evaluateExpressionString('20 - 6 / 2');
    assert.equal(r2.ok, true);
    if (r2.ok) assert.equal(r2.value, 17);
  });

  it('C06 Left-to-right multiplication/division: 20 ÷ 5 × 2 = 8', () => {
    let s = createInitialCalculatorState();
    s = enterDigits(s, '20');
    s = pressOperator(s, '/');
    s = pressDigit(s, '5');
    s = pressOperator(s, '*');
    s = pressDigit(s, '2');
    s = pressEquals(s);
    assert.equal(getDisplayValue(s), '8');

    const r = evaluateExpressionString('100 ÷ 5 × 2');
    assert.equal(r.ok, true);
    if (r.ok) assert.equal(r.value, 40);
  });

  it('C07 Decimal arithmetic: 0.1 + 0.2 = 0.3', () => {
    let s = createInitialCalculatorState();
    s = enterDigits(s, '0.1');
    s = pressOperator(s, '+');
    s = enterDigits(s, '0.2');
    s = pressEquals(s);
    assert.equal(getDisplayValue(s), '0.3');
  });

  it('C08 Leading zero collapse: 0005 = 5', () => {
    let s = createInitialCalculatorState();
    s = enterDigits(s, '0005');
    assert.equal(getDisplayValue(s), '5');
  });

  it('C09 Decimal leading zero: 000.5 = 0.5, 0.05 remains 0.05, and leading empty decimal becomes 0.', () => {
    let s1 = enterDigits(createInitialCalculatorState(), '000.5');
    assert.equal(getDisplayValue(s1), '0.5');

    let s2 = enterDigits(createInitialCalculatorState(), '0.05');
    assert.equal(getDisplayValue(s2), '0.05');

    const s3 = pressDecimal(createInitialCalculatorState());
    assert.equal(getDisplayValue(s3), '0.');
  });

  it('C10 Single decimal point: Second decimal is rejected', () => {
    let s = createInitialCalculatorState();
    s = enterDigits(s, '12.3');
    s = pressDecimal(s);
    s = pressDigit(s, '4');
    assert.equal(getDisplayValue(s), '12.34');
  });

  it('C11 Maximum 12-digit input: Extra digits are ignored; dot and minus excluded from count', () => {
    let s = createInitialCalculatorState();
    s = enterDigits(s, '123456789012345');
    assert.equal(getDisplayValue(s), '123456789012');
    assert.equal(s.currentEntry.replace(/[^0-9]/g, '').length, MAX_INPUT_DIGITS);

    // Leading '-' and '.' do not count toward the 12-digit limit
    let negDec = createInitialCalculatorState();
    negDec = enterDigits(negDec, '123456.789012');
    negDec = pressToggleSign(negDec);
    assert.equal(getDisplayValue(negDec), '-123456.789012');
    negDec = pressDigit(negDec, '9');
    assert.equal(getDisplayValue(negDec), '-123456.789012');
  });

  it('C12 Consecutive operator replacement: 5 + × 2 = 10', () => {
    let s = createInitialCalculatorState();
    s = pressDigit(s, '5');
    s = pressOperator(s, '+');
    s = pressOperator(s, '*');
    s = pressDigit(s, '2');
    s = pressEquals(s);
    assert.equal(getDisplayValue(s), '10');
  });

  it('C13 Percentage addition (bill-style): 200 + 10% = 220', () => {
    let s = createInitialCalculatorState();
    s = enterDigits(s, '200');
    s = pressOperator(s, '+');
    s = enterDigits(s, '10');
    s = pressPercent(s);
    s = pressEquals(s);
    assert.equal(getDisplayValue(s), '220');
  });

  it('C14 Percentage subtraction (bill-style): 200 - 10% = 180', () => {
    let s = createInitialCalculatorState();
    s = enterDigits(s, '200');
    s = pressOperator(s, '-');
    s = enterDigits(s, '10');
    s = pressPercent(s);
    s = pressEquals(s);
    assert.equal(getDisplayValue(s), '180');
  });

  it('C15 Percentage multiplication (bill-style): 200 × 10% = 20 (and preserves precedence)', () => {
    let s = createInitialCalculatorState();
    s = enterDigits(s, '200');
    s = pressOperator(s, '*');
    s = enterDigits(s, '10');
    s = pressPercent(s);
    s = pressEquals(s);
    assert.equal(getDisplayValue(s), '20');

    // Standard precedence with percentage: 100 + 20 * 10% = 102
    const prec = evaluateExpressionString('100 + 20 * 10%');
    assert.equal(prec.ok, true);
    if (prec.ok) assert.equal(prec.value, 102);
  });

  it('C16 Percentage division (bill-style): 200 ÷ 10% = 2000', () => {
    let s = createInitialCalculatorState();
    s = enterDigits(s, '200');
    s = pressOperator(s, '/');
    s = enterDigits(s, '10');
    s = pressPercent(s);
    s = pressEquals(s);
    assert.equal(getDisplayValue(s), '2000');
  });

  it('C17 Standalone percentage: 50% = 0.5', () => {
    let s = createInitialCalculatorState();
    s = enterDigits(s, '50');
    s = pressPercent(s);
    assert.equal(getDisplayValue(s), '0.5');
    s = pressEquals(s);
    assert.equal(getDisplayValue(s), '0.5');
  });

  it("C18 Divide by zero: Displays Can't divide by 0 and recovers on digit or C", () => {
    let s = createInitialCalculatorState();
    s = pressDigit(s, '9');
    s = pressOperator(s, '/');
    s = pressDigit(s, '0');
    s = pressEquals(s);
    assert.equal(s.error, DIVIDE_BY_ZERO_ERROR);
    assert.equal(getDisplayValue(s), "Can't divide by 0");

    // Digit after error starts fresh calculation
    const afterDigit = pressDigit(s, '7');
    assert.equal(afterDigit.error, null);
    assert.equal(getDisplayValue(afterDigit), '7');

    // C after error clears everything
    const afterClear = pressClear();
    assert.equal(afterClear.error, null);
    assert.equal(getDisplayValue(afterClear), '0');
  });

  it('C19 Repeat equals: 5 + 5 = 10, then 15, then 20 (plus -, *, /)', () => {
    let s = createInitialCalculatorState();
    s = pressDigit(s, '5');
    s = pressOperator(s, '+');
    s = pressDigit(s, '5');
    s = pressEquals(s);
    assert.equal(getDisplayValue(s), '10');
    s = pressEquals(s);
    assert.equal(getDisplayValue(s), '15');
    s = pressEquals(s);
    assert.equal(getDisplayValue(s), '20');

    // Repeat equals for multiplication: 2 * 3 = 6 -> 18
    let m = enterDigits(createInitialCalculatorState(), '2');
    m = pressOperator(m, '*');
    m = enterDigits(m, '3');
    m = pressEquals(m);
    assert.equal(getDisplayValue(m), '6');
    m = pressEquals(m);
    assert.equal(getDisplayValue(m), '18');
  });

  it('C20 Plus/minus: 5 becomes -5, -5 becomes 5, 0 remains 0', () => {
    let s = pressDigit(createInitialCalculatorState(), '5');
    s = pressToggleSign(s);
    assert.equal(getDisplayValue(s), '-5');
    s = pressToggleSign(s);
    assert.equal(getDisplayValue(s), '5');

    let zero = pressDigit(createInitialCalculatorState(), '0');
    zero = pressToggleSign(zero);
    assert.equal(getDisplayValue(zero), '0');
  });

  it('C21 Backspace: Deletes last character safely including decimals and negatives without deleting previous operands', () => {
    let s = enterDigits(createInitialCalculatorState(), '12.5');
    s = pressBackspace(s);
    assert.equal(getDisplayValue(s), '12.');
    s = pressBackspace(s);
    assert.equal(getDisplayValue(s), '12');

    let neg = pressToggleSign(enterDigits(createInitialCalculatorState(), '42'));
    neg = pressBackspace(neg);
    assert.equal(getDisplayValue(neg), '-4');
    neg = pressBackspace(neg);
    assert.equal(getDisplayValue(neg), '0');

    // Backspace with empty second operand must preserve [10, '+']
    let opState = pressOperator(enterDigits(createInitialCalculatorState(), '10'), '+');
    opState = pressBackspace(opState);
    assert.deepEqual(opState.tokens, [10, '+']);
    opState = pressDigit(opState, '5');
    opState = pressEquals(opState);
    assert.equal(getDisplayValue(opState), '15');
  });

  it('C22 Clear: Entire calculator state resets cleanly', () => {
    let s = enterDigits(createInitialCalculatorState(), '12');
    s = pressOperator(s, '+');
    s = enterDigits(s, '8');
    s = pressEquals(s);
    s = pressClear();
    assert.deepEqual(s, createInitialCalculatorState());
    assert.equal(getDisplayValue(s), '0');
  });

  it('C23 Incomplete expression: Consistent non-crashing behavior documented in engine', () => {
    // Documented rule: pressing '=' on an incomplete trailing operator (e.g. '5 + =', '5 × =')
    // strips the dangling operator, evaluates using the available operand ('5'), and sets
    // lastOperation = null so an incomplete operation is never repeated on subsequent '=' presses.
    let sPlus = pressOperator(pressDigit(createInitialCalculatorState(), '5'), '+');
    sPlus = pressEquals(sPlus);
    assert.equal(getDisplayValue(sPlus), '5');
    assert.equal(sPlus.lastOperation, null);
    assert.equal(getDisplayValue(pressEquals(sPlus)), '5');

    let sMul = pressOperator(pressDigit(createInitialCalculatorState(), '5'), '*');
    sMul = pressEquals(sMul);
    assert.equal(getDisplayValue(sMul), '5');
    assert.equal(sMul.lastOperation, null);

    // Empty expression followed by '=' remains in initial state
    const emptyEq = pressEquals(createInitialCalculatorState());
    assert.deepEqual(emptyEq, createInitialCalculatorState());
    assert.equal(getDisplayValue(emptyEq), '0');
  });

  it('C24 Large result: Exponential notation with 6 decimal places is used when > 12 chars without truncating value', () => {
    assert.equal(formatCalculatorResult(1234567890123456), '1.234568e+15');

    let s = enterDigits(createInitialCalculatorState(), '1000000');
    s = pressOperator(s, '*');
    s = enterDigits(s, '1000000');
    s = pressEquals(s);
    assert.equal(getDisplayValue(s), '1.000000e+12');
    assert.equal(s.evaluatedValue, 1000000000000);
  });

  it('C25 Invalid expression: Safe error handling; never returns NaN or Infinity', () => {
    const emptyEval = evaluateTokens([]);
    assert.equal(emptyEval.ok, false);

    const trailingOp = evaluateTokens([5, '+']);
    assert.equal(trailingOp.ok, false);
    if (!trailingOp.ok) assert.equal(trailingOp.error, INVALID_EXPRESSION_ERROR);

    const consecutiveOp = evaluateTokens([5, '+', '*']);
    assert.equal(consecutiveOp.ok, false);

    const nanInput = evaluateTokens([Number.NaN, '+', 1]);
    assert.equal(nanInput.ok, false);

    const badStr = evaluateExpressionString('abc + )');
    assert.equal(badStr.ok, false);

    const overflow = evaluateTokens([1e308, '*', 1e10]);
    assert.equal(overflow.ok, false);
  });
});

describe('Calculator Keypad Integration & Security / Scope Audits', () => {
  it('Keypad action dispatcher (reduceCalculatorState) executes full interactive flows cleanly', () => {
    let s = createInitialCalculatorState();
    s = reduceCalculatorState(s, { type: 'digit', digit: '2' });
    s = reduceCalculatorState(s, { type: 'operator', operator: '+' });
    s = reduceCalculatorState(s, { type: 'digit', digit: '3' });
    s = reduceCalculatorState(s, { type: 'operator', operator: '*' });
    s = reduceCalculatorState(s, { type: 'digit', digit: '4' });
    s = reduceCalculatorState(s, { type: 'equals' });
    assert.equal(getDisplayValue(s), '14');
    s = reduceCalculatorState(s, { type: 'clear' });
    assert.equal(getDisplayValue(s), '0');
  });

  it('Engine never uses eval() or Function constructor, and CalculatorModal stays isolated from Firebase/finance/ads', () => {
    const engineSrc = fs.readFileSync(path.resolve('src/lib/calculator-engine.ts'), 'utf-8');
    const modalSrc = fs.readFileSync(path.resolve('src/components/CalculatorModal.tsx'), 'utf-8');
    const homeViewSrc = fs.readFileSync(path.resolve('src/components/views/HomeView.tsx'), 'utf-8');
    const appSrc = fs.readFileSync(path.resolve('src/App.tsx'), 'utf-8');

    assert.equal(/\beval\s*\(/.test(engineSrc), false);
    assert.equal(/\bnew\s+Function\b|\bFunction\s*\(/.test(engineSrc), false);
    assert.equal(/parseInputToMinorUnits|formatMinorUnits|firebase|firestore|localStorage|sessionStorage|AdBanner|isPro|₹/.test(engineSrc), false);
    assert.equal(/firebase|firestore|localStorage|sessionStorage|AdBanner|isPro|parseInputToMinorUnits|formatMinorUnits|₹/.test(modalSrc), false);

    // HomeView has Calculator as fifth Quick Actions tile
    assert.match(homeViewSrc, /onOpenCalculator/);
    assert.match(homeViewSrc, /Calculator/);

    // App.tsx wires independent isCalculatorOpen modal state
    assert.match(appSrc, /const \[isCalculatorOpen, setIsCalculatorOpen\] = useState<boolean>\(false\)/);
    assert.match(appSrc, /onOpenCalculator=\{\(\) => setIsCalculatorOpen\(true\)\}/);
    assert.match(appSrc, /<CalculatorModal[\s\S]*isOpen=\{isCalculatorOpen\}/);
  });
});
