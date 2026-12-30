/**
 * Dual-mode rule & invariant editor:
 * - Visual mode: plain-English dropdown builder for non-programmers
 * - Expression mode: bounded expression text input with live syntax check
 */

import { useState } from 'react';
import { validateExpression } from '../rules/expression';
import {
  buildExpressionFromVisual,
  BYPASS_OPTIONS,
  describeVisualRule,
  FRIENDLY_NUMERIC_VARIABLES,
  OPERATOR_OPTIONS,
  parseVisualRule,
  type VisualBypassFlag,
  type VisualOperator,
  type VisualRuleDraft,
} from '../rules/visualBuilder';

interface RuleExpressionEditorProps {
  ariaLabel: string;
  expression: string;
  onChange: (nextExpression: string) => void;
  allowBypass?: boolean;
}

const DEFAULT_DRAFT: VisualRuleDraft = {
  leftVar: 'inventory',
  operator: '>=',
  rightKind: 'variable',
  rightVar: 'orderQty',
  rightNumber: 0,
  bypass: 'none',
};

export function RuleExpressionEditor({
  ariaLabel,
  expression,
  onChange,
  allowBypass = true,
}: RuleExpressionEditorProps) {
  const parsed = parseVisualRule(expression);
  const [mode, setMode] = useState<'visual' | 'expression'>(
    parsed ? 'visual' : 'expression'
  );
  const check = validateExpression(expression);

  const activeDraft = parsed ?? DEFAULT_DRAFT;

  const updateDraft = (patch: Partial<VisualRuleDraft>) => {
    const next: VisualRuleDraft = { ...activeDraft, ...patch };
    onChange(buildExpressionFromVisual(next));
  };

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <div
          role="group"
          aria-label={`Editor mode for ${ariaLabel}`}
          className="inline-flex h-7 rounded-[8px] bg-[#f5f5f5] p-0.5 text-[11px] font-medium"
        >
          <button
            type="button"
            disabled={!parsed}
            onClick={() => setMode('visual')}
            title={
              parsed
                ? 'Switch to guided visual dropdowns'
                : 'This custom expression is editable in Expression mode'
            }
            className={`rounded-[6px] px-2 transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
              mode === 'visual' && parsed
                ? 'bg-white text-black shadow-xs'
                : 'text-[#737373] hover:text-black'
            }`}
          >
            Visual
          </button>
          <button
            type="button"
            onClick={() => setMode('expression')}
            className={`rounded-[6px] px-2 transition-colors ${
              mode === 'expression' || !parsed
                ? 'bg-white text-black shadow-xs'
                : 'text-[#737373] hover:text-black'
            }`}
          >
            Expression
          </button>
        </div>
        {!parsed && (
          <span className="text-[11px] text-[#737373]">Custom formula</span>
        )}
      </div>

      {mode === 'visual' && parsed ? (
        <div className="space-y-2 rounded-[8px] border border-[#e5e5e5] bg-[#fafafa] p-2.5">
          <div className="grid grid-cols-1 gap-2">
            <div>
              <label className="block text-[11px] font-medium text-[#737373]">
                When
              </label>
              <select
                aria-label={`Check value for ${ariaLabel}`}
                value={activeDraft.leftVar}
                onChange={(e) => updateDraft({ leftVar: e.target.value })}
                className="mt-0.5 h-8 w-full rounded-[6px] border border-[#e5e5e5] bg-white px-2 text-[12px] text-black focus:border-black focus:outline-none"
              >
                {FRIENDLY_NUMERIC_VARIABLES.map((v) => (
                  <option key={v.name} value={v.name}>
                    {v.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-[11px] font-medium text-[#737373]">
                  Condition
                </label>
                <select
                  aria-label={`Condition for ${ariaLabel}`}
                  value={activeDraft.operator}
                  onChange={(e) =>
                    updateDraft({ operator: e.target.value as VisualOperator })
                  }
                  className="mt-0.5 h-8 w-full rounded-[6px] border border-[#e5e5e5] bg-white px-2 text-[12px] text-black focus:border-black focus:outline-none"
                >
                  {OPERATOR_OPTIONS.map((op) => (
                    <option key={op.value} value={op.value}>
                      {op.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-medium text-[#737373]">
                  Compare to
                </label>
                <select
                  aria-label={`Compare type for ${ariaLabel}`}
                  value={activeDraft.rightKind}
                  onChange={(e) =>
                    updateDraft({
                      rightKind: e.target.value as 'variable' | 'number',
                    })
                  }
                  className="mt-0.5 h-8 w-full rounded-[6px] border border-[#e5e5e5] bg-white px-2 text-[12px] text-black focus:border-black focus:outline-none"
                >
                  <option value="variable">Another value</option>
                  <option value="number">Fixed number</option>
                </select>
              </div>
            </div>

            {activeDraft.rightKind === 'variable' ? (
              <select
                aria-label={`Comparison value for ${ariaLabel}`}
                value={activeDraft.rightVar}
                onChange={(e) => updateDraft({ rightVar: e.target.value })}
                className="h-8 w-full rounded-[6px] border border-[#e5e5e5] bg-white px-2 text-[12px] text-black focus:border-black focus:outline-none"
              >
                {FRIENDLY_NUMERIC_VARIABLES.map((v) => (
                  <option key={v.name} value={v.name}>
                    {v.label}
                  </option>
                ))}
              </select>
            ) : (
              <input
                type="number"
                aria-label={`Threshold number for ${ariaLabel}`}
                value={activeDraft.rightNumber}
                onChange={(e) =>
                  updateDraft({ rightNumber: Number(e.target.value) })
                }
                className="h-8 w-full rounded-[6px] border border-[#e5e5e5] bg-white px-2 text-[12px] tabular-nums text-black focus:border-black focus:outline-none"
              />
            )}

            {allowBypass && (
              <div>
                <label className="block text-[11px] font-medium text-[#737373]">
                  Exception
                </label>
                <select
                  aria-label={`Exception setting for ${ariaLabel}`}
                  value={activeDraft.bypass}
                  onChange={(e) =>
                    updateDraft({ bypass: e.target.value as VisualBypassFlag })
                  }
                  className="mt-0.5 h-8 w-full rounded-[6px] border border-[#e5e5e5] bg-white px-2 text-[12px] text-black focus:border-black focus:outline-none"
                >
                  {BYPASS_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          <p className="border-t border-[#e5e5e5] pt-2 text-[11px] leading-4 text-[#171717]">
            {describeVisualRule(activeDraft)}
          </p>
        </div>
      ) : (
        <input
          type="text"
          aria-label={ariaLabel}
          value={expression}
          onChange={(e) => onChange(e.target.value)}
          className="h-8 w-full rounded-[6px] border border-[#e5e5e5] bg-[#fafafa] px-2.5 font-mono text-[12px] text-black focus:border-black focus:outline-none"
        />
      )}

      {!check.valid && (
        <div className="text-[12px] text-[#dc2626]">{check.error}</div>
      )}
    </div>
  );
}
