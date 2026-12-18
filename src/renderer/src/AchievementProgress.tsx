import { useEffect, useRef, useState } from 'react';
import type { CachedStat } from '../../shared/studioApi.js';
import { canSetStat } from '../../shared/statBounds.js';
import styles from './gameDetails.module.scss';

interface ProgressProps {
  name: string;
  target: number;
  minimum: number;
  value: number;
  editor:
    | {
        stat: CachedStat;
        pending: number | undefined;
        onStage: ((value: number) => void) | undefined;
      }
    | undefined;
}

export const AchievementProgress = ({ name, target, minimum, value, editor }: ProgressProps) => {
  const [editing, setEditing] = useState(false);
  const slider = useRef<HTMLInputElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const restoreFocus = useRef(false);
  const pending = editor?.pending !== undefined;
  const displayed = editor?.pending ?? value;
  const ceiling = Math.max(target, value);
  const sliderMax = editor?.stat.kind === 'integer' ? Math.floor(ceiling) : ceiling;
  const editable = Boolean(
    editor?.onStage &&
    editor.stat.permission === 0 &&
    editor.stat.kind !== 'unsupported' &&
    sliderMax > 0,
  );
  const blocked = pending && !canSetStat(editor.stat, value, displayed);
  const expanded = editing && editable;
  useEffect(() => {
    if (expanded) slider.current?.focus({ preventScroll: true });
    else if (restoreFocus.current) {
      restoreFocus.current = false;
      trigger.current?.focus({ preventScroll: true });
    }
  }, [expanded]);

  const close = () => {
    restoreFocus.current = true;
    setEditing(false);
  };
  const label = `${String(displayed)} / ${String(target)}${pending ? ' · Pending' : ''}`;
  const trackMin = editable ? 0 : minimum;
  const trackMax = editable ? sliderMax : target;
  const track = (
    <progress
      aria-hidden={expanded}
      aria-label={`Progress towards ${name}`}
      max={trackMax - trackMin}
      value={Math.min(trackMax, Math.max(trackMin, displayed)) - trackMin}
    />
  );
  const progress = (
    <>
      <span className={styles.progressLabel}>{label}</span>
      {track}
    </>
  );
  return (
    <div
      className={styles.achievementProgress}
      data-pending={pending}
      data-invalid={blocked}
      data-pending-edit={pending}
      tabIndex={-1}
    >
      {expanded && editor?.onStage ? (
        <div
          className={styles.inlineProgressEditor}
          onKeyDown={(event) => {
            if (event.key === 'Escape') {
              event.preventDefault();
              close();
            }
          }}
        >
          <span className={styles.progressLabel}>{label}</span>
          {track}
          <input
            ref={slider}
            type={'range'}
            aria-label={`Progress for ${name}`}
            aria-valuetext={label}
            aria-invalid={blocked}
            min={0}
            max={sliderMax}
            step={editor.stat.kind === 'integer' ? 1 : 'any'}
            value={Math.max(0, Math.min(sliderMax, displayed))}
            onChange={(event) => editor.onStage?.(event.target.valueAsNumber)}
          />
          <button type={'button'} onClick={close}>
            Done
          </button>
        </div>
      ) : editable ? (
        <button
          className={styles.progressTrigger}
          ref={trigger}
          type={'button'}
          aria-label={`Edit progress for ${name}, ${label}`}
          onClick={() => {
            setEditing(true);
          }}
        >
          {progress}
        </button>
      ) : (
        <div className={styles.progressTrigger}>{progress}</div>
      )}
      {blocked && (
        <small className={styles.progressWarning} role={'status'}>
          {editor.stat.incrementOnly && displayed < value
            ? 'Steam only allows increases for this stat.'
            : 'This value is outside Steam’s write limits.'}
        </small>
      )}
    </div>
  );
};
