import { canSetStat, statBounds } from '../../shared/statBounds.js';
import { useState } from 'react';
import type { CachedStat } from '../../shared/studioApi.js';
import styles from './gameDetails.module.scss';

export const StatControls = ({
  stat,
  current,
  pending,
  onStage,
}: {
  stat: CachedStat;
  current: number | null;
  pending: number | undefined;
  onStage: ((value: number) => void) | undefined;
}) => {
  const [draft, setDraft] = useState<string>();
  const { min, max } = statBounds(stat, current);
  const step = stat.kind === 'integer' ? 1 : 'any';
  const number = draft === undefined || draft.trim() === '' ? NaN : Number(draft);
  const valid = current !== null && canSetStat(stat, current, number);
  const selected = pending ?? current;
  const label = `Value for ${stat.name}`;
  const editable =
    stat.permission === 0 &&
    stat.kind !== 'unsupported' &&
    current !== null &&
    max !== null &&
    max > min &&
    current >= min &&
    current <= max;
  return (
    <div className={styles.row}>
      <div className={styles.copy}>
        <strong>{stat.name}</strong>
        <p>
          {stat.id} ·{' '}
          {stat.kind === 'integer'
            ? 'Integer'
            : stat.kind === 'float'
              ? 'Decimal'
              : 'Unsupported type'}
        </p>
        <p>
          {current === null ? 'Current value unavailable' : <>Current value {current}</>}
          {stat.incrementOnly && ' · Increase only'}
          {stat.permission !== 0 && ' · Protected or unknown permission'}
        </p>
      </div>
      {editable && onStage && selected !== null ? (
        <div className={styles.statControls}>
          <input
            type={'range'}
            aria-label={label + ' slider'}
            min={min}
            max={max}
            step={step}
            value={selected}
            onChange={(event) => {
              onStage(Number(event.target.value));
              setDraft(undefined);
            }}
          />
          <input
            type={'number'}
            aria-label={label}
            min={min}
            max={max}
            step={step}
            value={draft ?? selected}
            aria-invalid={draft !== undefined && !valid}
            onChange={(event) => {
              setDraft(event.target.value);
              if (
                event.target.value !== '' &&
                canSetStat(stat, current, event.target.valueAsNumber)
              )
                onStage(event.target.valueAsNumber);
            }}
            onBlur={() => {
              setDraft(undefined);
            }}
          />
          <small>
            {min}–{max} {pending !== undefined && ' · Pending'}
          </small>
        </div>
      ) : (
        <span>{stat.max === null ? 'Maximum unavailable' : <>Maximum {stat.max}</>}</span>
      )}
    </div>
  );
};
