import React, { useCallback, useEffect, useState } from 'react';
import { Delete, Divide, Equal, Minus, Percent, Plus, X } from 'lucide-react';
import { Modal } from './ui/Modal.tsx';
import {
  CalculatorOperator,
  CalculatorState,
  createInitialCalculatorState,
  getDisplayValue,
  pressBackspace,
  pressClear,
  pressDecimal,
  pressDigit,
  pressEquals,
  pressOperator,
  pressPercent,
  pressToggleSign
} from '../lib/calculator-engine.ts';

interface CalculatorModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export type CalculatorAction =
  | { type: 'digit'; digit: string }
  | { type: 'decimal' }
  | { type: 'operator'; operator: CalculatorOperator }
  | { type: 'percent' }
  | { type: 'toggleSign' }
  | { type: 'backspace' }
  | { type: 'clear' }
  | { type: 'equals' };

export function reduceCalculatorState(
  state: CalculatorState,
  action: CalculatorAction
): CalculatorState {
  switch (action.type) {
    case 'digit':
      return pressDigit(state, action.digit);
    case 'decimal':
      return pressDecimal(state);
    case 'operator':
      return pressOperator(state, action.operator);
    case 'percent':
      return pressPercent(state);
    case 'toggleSign':
      return pressToggleSign(state);
    case 'backspace':
      return pressBackspace(state);
    case 'clear':
      return pressClear();
    case 'equals':
      return pressEquals(state);
  }
}

export const CalculatorModal: React.FC<CalculatorModalProps> = ({ isOpen, onClose }) => {
  const [state, setState] = useState<CalculatorState>(() => createInitialCalculatorState());

  // Always start with a fresh calculation session whenever modal opens/closes
  useEffect(() => {
    if (!isOpen) {
      setState(createInitialCalculatorState());
    }
  }, [isOpen]);

  const dispatch = useCallback((action: CalculatorAction) => {
    setState((prev) => reduceCalculatorState(prev, action));
  }, []);

  // Optional physical keyboard support while calculator modal is open
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }

      // Preserve shared Modal Escape dismissal behavior
      if (e.key === 'Escape') return;

      if (/^[0-9]$/.test(e.key)) {
        e.preventDefault();
        dispatch({ type: 'digit', digit: e.key });
        return;
      }

      if (e.key === '.') {
        e.preventDefault();
        dispatch({ type: 'decimal' });
        return;
      }

      if (e.key === '+' || e.key === '-' || e.key === '*' || e.key === '/') {
        e.preventDefault();
        dispatch({ type: 'operator', operator: e.key });
        return;
      }

      if (e.key === '%') {
        e.preventDefault();
        dispatch({ type: 'percent' });
        return;
      }

      if (e.key === 'Enter' || e.key === '=') {
        e.preventDefault();
        dispatch({ type: 'equals' });
        return;
      }

      if (e.key === 'Backspace') {
        e.preventDefault();
        dispatch({ type: 'backspace' });
        return;
      }

      if (e.key === 'c' || e.key === 'C' || e.key === 'Delete') {
        e.preventDefault();
        dispatch({ type: 'clear' });
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, dispatch]);

  const displayValue = getDisplayValue(state);
  const hasError = Boolean(state.error);

  const resultTextSizeClass = hasError
    ? 'text-xl sm:text-2xl text-rose-600'
    : displayValue.length > 10
    ? 'text-2xl sm:text-3xl text-slate-900'
    : 'text-3xl sm:text-4xl text-slate-900';

  const baseKeyClass =
    'min-h-[56px] min-w-[56px] rounded-xl flex items-center justify-center touch-manipulation select-none cursor-pointer active:scale-95 transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600';
  const numberKeyClass = `${baseKeyClass} bg-white text-slate-900 border border-slate-200/80 hover:bg-slate-50 active:bg-slate-100 text-xl font-semibold`;
  const operatorKeyClass = `${baseKeyClass} bg-blue-50 text-blue-600 border border-blue-100/80 hover:bg-blue-100/80 active:bg-blue-100 text-lg font-bold`;
  const utilityRoseKeyClass = `${baseKeyClass} bg-rose-50 text-rose-600 border border-rose-100/80 hover:bg-rose-100/80 active:bg-rose-100 text-lg font-bold`;
  const equalsKeyClass = `${baseKeyClass} bg-blue-600 text-white hover:bg-blue-700 active:bg-blue-800 shadow-xs text-xl font-bold`;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      maxWidth="sm"
      title="Calculator"
      subtitle="Quick math — no expense is recorded"
    >
      <div className="space-y-4">
        {/* Two-line Calculator Display */}
        <div className="bg-slate-50 rounded-xl px-4 py-3.5 border border-slate-200/80">
          <div
            aria-live="polite"
            className="text-xs text-slate-500 text-right min-h-[1.25rem] truncate"
          >
            {state.expressionDisplay || '\u00A0'}
          </div>
          <div
            data-testid="calculator-display"
            aria-live="polite"
            className={`mt-1 text-right font-bold tracking-tight truncate [font-family:'JetBrains_Mono',monospace] [font-variant-numeric:tabular-nums] ${resultTextSizeClass}`}
          >
            {displayValue}
          </div>
        </div>

        {/* Exact 4 x 5 Calculator Keypad Grid */}
        <div className="grid grid-cols-4 gap-2.5">
          {/* Row 1: C, Backspace, %, ÷ */}
          <button
            type="button"
            aria-label="Clear"
            onClick={() => dispatch({ type: 'clear' })}
            className={utilityRoseKeyClass}
          >
            C
          </button>
          <button
            type="button"
            aria-label="Backspace"
            onClick={() => dispatch({ type: 'backspace' })}
            className={utilityRoseKeyClass}
          >
            <Delete className="w-5 h-5 stroke-[2.2]" />
          </button>
          <button
            type="button"
            aria-label="Percent"
            onClick={() => dispatch({ type: 'percent' })}
            className={operatorKeyClass}
          >
            <Percent className="w-5 h-5 stroke-[2.2]" />
          </button>
          <button
            type="button"
            aria-label="Divide"
            onClick={() => dispatch({ type: 'operator', operator: '/' })}
            className={operatorKeyClass}
          >
            <Divide className="w-5 h-5 stroke-[2.2]" />
          </button>

          {/* Row 2: 7, 8, 9, × */}
          <button
            type="button"
            aria-label="Number 7"
            onClick={() => dispatch({ type: 'digit', digit: '7' })}
            className={numberKeyClass}
          >
            7
          </button>
          <button
            type="button"
            aria-label="Number 8"
            onClick={() => dispatch({ type: 'digit', digit: '8' })}
            className={numberKeyClass}
          >
            8
          </button>
          <button
            type="button"
            aria-label="Number 9"
            onClick={() => dispatch({ type: 'digit', digit: '9' })}
            className={numberKeyClass}
          >
            9
          </button>
          <button
            type="button"
            aria-label="Multiply"
            onClick={() => dispatch({ type: 'operator', operator: '*' })}
            className={operatorKeyClass}
          >
            <X className="w-5 h-5 stroke-[2.2]" />
          </button>

          {/* Row 3: 4, 5, 6, − */}
          <button
            type="button"
            aria-label="Number 4"
            onClick={() => dispatch({ type: 'digit', digit: '4' })}
            className={numberKeyClass}
          >
            4
          </button>
          <button
            type="button"
            aria-label="Number 5"
            onClick={() => dispatch({ type: 'digit', digit: '5' })}
            className={numberKeyClass}
          >
            5
          </button>
          <button
            type="button"
            aria-label="Number 6"
            onClick={() => dispatch({ type: 'digit', digit: '6' })}
            className={numberKeyClass}
          >
            6
          </button>
          <button
            type="button"
            aria-label="Subtract"
            onClick={() => dispatch({ type: 'operator', operator: '-' })}
            className={operatorKeyClass}
          >
            <Minus className="w-5 h-5 stroke-[2.2]" />
          </button>

          {/* Row 4: 1, 2, 3, + */}
          <button
            type="button"
            aria-label="Number 1"
            onClick={() => dispatch({ type: 'digit', digit: '1' })}
            className={numberKeyClass}
          >
            1
          </button>
          <button
            type="button"
            aria-label="Number 2"
            onClick={() => dispatch({ type: 'digit', digit: '2' })}
            className={numberKeyClass}
          >
            2
          </button>
          <button
            type="button"
            aria-label="Number 3"
            onClick={() => dispatch({ type: 'digit', digit: '3' })}
            className={numberKeyClass}
          >
            3
          </button>
          <button
            type="button"
            aria-label="Add"
            onClick={() => dispatch({ type: 'operator', operator: '+' })}
            className={operatorKeyClass}
          >
            <Plus className="w-5 h-5 stroke-[2.2]" />
          </button>

          {/* Row 5: +/−, 0, ., = */}
          <button
            type="button"
            aria-label="Toggle sign"
            onClick={() => dispatch({ type: 'toggleSign' })}
            className={numberKeyClass}
          >
            +/−
          </button>
          <button
            type="button"
            aria-label="Number 0"
            onClick={() => dispatch({ type: 'digit', digit: '0' })}
            className={numberKeyClass}
          >
            0
          </button>
          <button
            type="button"
            aria-label="Decimal point"
            onClick={() => dispatch({ type: 'decimal' })}
            className={numberKeyClass}
          >
            .
          </button>
          <button
            type="button"
            aria-label="Equals"
            onClick={() => dispatch({ type: 'equals' })}
            className={equalsKeyClass}
          >
            <Equal className="w-5 h-5 stroke-[2.4]" />
          </button>
        </div>
      </div>
    </Modal>
  );
};
