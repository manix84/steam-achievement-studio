import type { ComponentPropsWithoutRef } from 'react';
import styles from './busyButton.module.scss';

export const BusyButton = ({
  busy,
  disabled,
  children,
  className,
  ...props
}: ComponentPropsWithoutRef<'button'> & { busy: boolean }) => (
  <button
    {...props}
    className={[styles.button, className].filter(Boolean).join(' ')}
    disabled={busy || disabled}
    aria-busy={busy}
  >
    <span className={styles.label}>{children}</span>
    {busy && <span className={styles.spinner} aria-hidden={true} />}
  </button>
);
