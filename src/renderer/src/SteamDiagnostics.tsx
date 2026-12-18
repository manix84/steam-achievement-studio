import { useCallback, useEffect, useRef, useState } from 'react';
import type { SteamDiagnostic } from '../../shared/schemas/steamProtocol.js';
import { BusyButton } from './BusyButton.js';
import styles from './preferences.module.scss';

export const SteamDiagnostics = ({
  localMode,
  onDisable,
}: {
  localMode: boolean;
  onDisable: () => void;
}) => {
  const [report, setReport] = useState<SteamDiagnostic>();
  const [loading, setLoading] = useState(localMode);
  const [failed, setFailed] = useState(false);
  const inFlight = useRef(false);
  const refresh = useCallback(async () => {
    if (!localMode || inFlight.current) return;
    inFlight.current = true;
    setLoading(true);
    setFailed(false);
    try {
      setReport(await window.studio.getDiagnostics());
    } catch {
      setFailed(true);
    } finally {
      inFlight.current = false;
      setLoading(false);
    }
  }, [localMode]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const details = report && [
    ['Platform', `${report.platform} · ${report.architecture}`],
    ['Installation', report.installationPath ?? 'Not found'],
    [
      'Steam process',
      report.processDetectionError ?? (report.running ? 'Running' : 'Not detected'),
    ],
    ['Native library', report.nativeLibraryPath ?? 'Not found'],
    ['Live Steam connection', report.capabilities.steamConnection ? 'Available' : 'Unavailable'],
    ['Skipped library or play history files', report.installedLibrary?.skipped ?? 'Unavailable'],
  ];

  return (
    <div className={styles.card}>
      <h3>Steam diagnostics</h3>
      {localMode ? (
        <>
          {failed && <p role={'alert'}>Steam diagnostics failed.</p>}
          {details && (
            <dl className={styles.diagnosticDetails}>
              {details.map(([label, value]) => (
                <div key={label}>
                  <dt>{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
          )}
          {report && report.limitations.length > 0 && (
            <ul>
              {report.limitations.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          )}
        </>
      ) : (
        <p>Steam diagnostics are available in Local mode.</p>
      )}
      <div className={styles.actions}>
        {localMode && (
          <BusyButton
            type={'button'}
            busy={loading}
            onClick={() => {
              void refresh();
            }}
          >
            Refresh diagnostics
          </BusyButton>
        )}
        <button type={'button'} onClick={onDisable}>
          Disable developer mode
        </button>
      </div>
    </div>
  );
};
