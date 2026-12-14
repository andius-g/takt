import React, { useEffect, useState } from 'react';
import { AppSettings, DayRecord, KeypadRequest, SessionBlock } from './timeTracking';
import {
  format2,
  formatSecsToHhMm,
  formatSignedHhMm,
  formatSignedHhMmSs,
  formatTimePartsHM,
  getDayBreakdown,
  getNowSecsOfDay,
  getStampStatusInfo,
  isEndAfterStart,
  parseHhMmString,
} from './timeEngine';
import { safeVibrate } from './themeEngine';

interface Props {
  now: Date;
  settings: AppSettings;
  todayRecord: DayRecord | null;
  onUpdateTodayRecord: (next: DayRecord) => void;
  onOpenKeypad: (req: KeypadRequest) => void;
  activeKeypadId: string | null;
  onSetActiveKeypadId: (id: string | null) => void;
}

export const DayScreen: React.FC<Props> = ({
  now,
  settings,
  todayRecord,
  onUpdateTodayRecord,
  onOpenKeypad,
  activeKeypadId,
  onSetActiveKeypadId,
}) => {
  const sessions: SessionBlock[] =
    todayRecord?.sessions && todayRecord.sessions.length > 0
      ? todayRecord.sessions
      : [{ start: null, end: null }];

  // Draft text map so partial hh:mm typing like "07:_" stays responsive
  const [drafts, setDrafts] = useState<Record<string, string>>({});

  useEffect(() => {
    setDrafts({});
  }, [todayRecord?.sessions]);

  const statusInfo = getStampStatusInfo(todayRecord);
  const statusClass =
    statusInfo.state === 'final'
      ? 'is-finalized'
      : statusInfo.state === 'in'
      ? 'is-stamped-in'
      : statusInfo.state === 'out'
      ? 'is-stamped-out'
      : 'is-neutral';

  const commitSessionField = (
    idx: number,
    field: 'start' | 'end',
    rawVal: string,
    finalized: boolean
  ) => {
    const key = `${idx}-${field}`;
    if (!finalized) {
      setDrafts((prev) => ({ ...prev, [key]: rawVal }));
      return;
    }

    setDrafts((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });

    const parsed = rawVal.trim() ? parseHhMmString(rawVal) : null;
    const nextSessions = sessions.map((b, i) =>
      i === idx ? { ...b, [field]: parsed } : { ...b }
    );
    const cleaned = nextSessions.filter(
      (b, i) => i === 0 || b.start !== null || b.end !== null
    );
    const finalSessions = cleaned.filter((b) => b.start !== null || b.end !== null);

    const nextRecord: DayRecord = {
      status: todayRecord?.status && todayRecord.status !== 'free' ? todayRecord.status : 'work',
      sessions: finalSessions,
      smokeCount: todayRecord?.smokeCount || 0,
      smokeTotalMins: (todayRecord?.smokeCount || 0) * settings.smokeMinutesPerBreak,
      dayFinalized:
        field === 'end' && parsed === null ? false : Boolean(todayRecord?.dayFinalized),
    };
    onUpdateTodayRecord(nextRecord);
  };

  const handleAddBlock = () => {
    safeVibrate(6);
    const nextSessions = [...sessions, { start: null, end: null }];
    onUpdateTodayRecord({
      status: 'work',
      sessions: nextSessions,
      smokeCount: todayRecord?.smokeCount || 0,
      smokeTotalMins: (todayRecord?.smokeCount || 0) * settings.smokeMinutesPerBreak,
      dayFinalized: false,
    });
  };

  const handleDeleteBlock = (idx: number) => {
    safeVibrate(6);
    const nextSessions = sessions.filter((_, i) => i !== idx);
    onUpdateTodayRecord({
      status: todayRecord?.status || 'work',
      sessions: nextSessions,
      smokeCount: todayRecord?.smokeCount || 0,
      smokeTotalMins: (todayRecord?.smokeCount || 0) * settings.smokeMinutesPerBreak,
      dayFinalized: Boolean(todayRecord?.dayFinalized),
    });
  };

  const handleSmokeDelta = (delta: number) => {
    safeVibrate(5);
    const nextCount = Math.max(0, Math.min(50, (todayRecord?.smokeCount || 0) + delta));
    onUpdateTodayRecord({
      status: todayRecord?.status || 'work',
      sessions: todayRecord?.sessions || [],
      smokeCount: nextCount,
      smokeTotalMins: nextCount * settings.smokeMinutesPerBreak,
      dayFinalized: Boolean(todayRecord?.dayFinalized),
    });
  };

  const hasInvalidBlock = sessions.some(
    (b) => b.start && b.end && !isEndAfterStart(b.start, b.end)
  );

  const nowSecs = getNowSecsOfDay(now);
  const breakdown = getDayBreakdown(todayRecord, nowSecs, settings.smokeMinutesPerBreak);
  const dow = now.getDay();
  const sollSecsToday =
    dow === 0 || dow === 6 ? 0 : settings.sollHours * 3600 + settings.sollMinutes * 60;
  const diffSecs = breakdown.netSecs - sollSecsToday;

  const smokeCount = todayRecord?.smokeCount || 0;
  const gapMins = Math.round(breakdown.gapSecs / 60);

  return (
    <div className="feature-section">
      <div className="bg-hour-watermark" aria-hidden="true">
        {format2(now.getHours())}
      </div>

      <div className={`clock-status-card ${statusClass}`} aria-live="polite">
        <div className="clock-status-top">
          <span className="status-dot" />
          <span>{statusInfo.cardLabel}</span>
        </div>
        {statusInfo.cardDetail && (
          <div className="clock-status-detail">{statusInfo.cardDetail}</div>
        )}
      </div>

      <div className="clock-blocks-stack">
        {sessions.map((blk, idx) => {
          const startKey = `${idx}-start`;
          const endKey = `${idx}-end`;
          const startVal = drafts[startKey] ?? formatTimePartsHM(blk.start);
          const endVal = drafts[endKey] ?? formatTimePartsHM(blk.end);
          const isInvalid = !!(blk.start && blk.end && !isEndAfterStart(blk.start, blk.end));

          return (
            <div key={idx} className="clock-block-row">
              <div className="dual-manual-pills">
                <div
                  className={`kg-pill pill-start${
                    activeKeypadId === `clock-${startKey}` ? ' is-active' : ''
                  }`}
                >
                  <span className="kg-pill-tag">K</span>
                  <input
                    type="text"
                    className="kg-pill-input"
                    placeholder="hh:mm"
                    aria-label={`Block ${idx + 1} Kommen`}
                    value={startVal}
                    readOnly={settings.keyboardMode === 'app'}
                    inputMode={settings.keyboardMode === 'app' ? 'none' : 'numeric'}
                    onPointerDown={(e) => {
                      if (settings.keyboardMode === 'app') {
                        e.preventDefault();
                        safeVibrate(4);
                        onSetActiveKeypadId(`clock-${startKey}`);
                        onOpenKeypad({
                          mode: 'hhmm',
                          label: `#${idx + 1} Kommen (hh:mm)`,
                          initialValue: formatTimePartsHM(blk.start),
                          onChange: (val, fin) => commitSessionField(idx, 'start', val, fin),
                          onEnter: () => {
                            onSetActiveKeypadId(`clock-${endKey}`);
                            onOpenKeypad({
                              mode: 'hhmm',
                              label: `#${idx + 1} Gehen (hh:mm)`,
                              initialValue: formatTimePartsHM(blk.end),
                              onChange: (val, fin) => commitSessionField(idx, 'end', val, fin),
                            });
                          },
                        });
                      }
                    }}
                    onChange={(e) => {
                      if (settings.keyboardMode === 'system') {
                        commitSessionField(idx, 'start', e.target.value, false);
                      }
                    }}
                    onBlur={(e) => {
                      if (settings.keyboardMode === 'system') {
                        commitSessionField(idx, 'start', e.target.value, true);
                      }
                    }}
                  />
                </div>

                <div
                  className={`kg-pill pill-end${
                    activeKeypadId === `clock-${endKey}` ? ' is-active' : ''
                  }${isInvalid ? ' is-invalid' : ''}`}
                >
                  <span className="kg-pill-tag">G</span>
                  <input
                    type="text"
                    className="kg-pill-input"
                    placeholder="hh:mm"
                    aria-label={`Block ${idx + 1} Gehen`}
                    value={endVal}
                    readOnly={settings.keyboardMode === 'app'}
                    inputMode={settings.keyboardMode === 'app' ? 'none' : 'numeric'}
                    onPointerDown={(e) => {
                      if (settings.keyboardMode === 'app') {
                        e.preventDefault();
                        safeVibrate(4);
                        onSetActiveKeypadId(`clock-${endKey}`);
                        onOpenKeypad({
                          mode: 'hhmm',
                          label: `#${idx + 1} Gehen (hh:mm)`,
                          initialValue: formatTimePartsHM(blk.end),
                          onChange: (val, fin) => commitSessionField(idx, 'end', val, fin),
                        });
                      }
                    }}
                    onChange={(e) => {
                      if (settings.keyboardMode === 'system') {
                        commitSessionField(idx, 'end', e.target.value, false);
                      }
                    }}
                    onBlur={(e) => {
                      if (settings.keyboardMode === 'system') {
                        commitSessionField(idx, 'end', e.target.value, true);
                      }
                    }}
                  />
                </div>
              </div>

              {sessions.length > 1 && (
                <button
                  type="button"
                  className="btn-clock-block-del"
                  aria-label="Block löschen"
                  onClick={() => handleDeleteBlock(idx)}
                >
                  ×
                </button>
              )}
            </div>
          );
        })}
      </div>

      {hasInvalidBlock && (
        <div className="clock-validation-hint">Gehen muss größer sein als Kommen</div>
      )}

      <button type="button" className="btn-add-clock-block" onClick={handleAddBlock}>
        + Weiteren Block hinzufügen
      </button>

      {settings.isSmoker && (
        <div className="time-input-pair">
          <button type="button" className="btn-now" onClick={() => handleSmokeDelta(1)}>
            🚬 Raucherpause
          </button>
          <div className="smoke-counter-box">
            <span>
              {smokeCount}× (-{smokeCount * settings.smokeMinutesPerBreak}m)
            </span>
            <button
              type="button"
              className="btn-smoke-minus"
              aria-label="Pause abziehen"
              onClick={() => handleSmokeDelta(-1)}
            >
              −
            </button>
          </div>
        </div>
      )}

      {gapMins > 0 && (
        <div className="sessions-break-bar">
          <span>Unterbrechung (angerechnet):</span>
          <strong>{gapMins} min</strong>
        </div>
      )}

      <div className="output-decimal-container">
        <div className="output-decimal">
          <h3>
            {breakdown.isLive && <span className="live-dot" />}
            {breakdown.isLive ? 'Bisher (Netto)' : 'Dezimal (h)'}
          </h3>
          <div className="kpi-val">
            {breakdown.presSecs > 0
              ? breakdown.isLive
                ? `${formatSecsToHhMm(breakdown.netSecs)} h`
                : `${(breakdown.netSecs / 3600).toFixed(2).replace('.', ',')} h`
              : '-'}
          </div>
          {breakdown.presSecs > 0 && (
            <div className="output-sub-hint">
              {breakdown.isLive
                ? `${(breakdown.netSecs / 3600).toFixed(2).replace('.', ',')} dez.${
                    breakdown.deductSecs > 0
                      ? ` · -${Math.round(breakdown.deductSecs / 60)}m Pause`
                      : ''
                  }`
                : `${formatSecsToHhMm(breakdown.netSecs)} h${
                    breakdown.deductSecs > 0
                      ? ` (-${Math.round(breakdown.deductSecs / 60)}m)`
                      : ''
                  }`}
            </div>
          )}
        </div>

        <div className="output-decimal">
          <h3>
            {breakdown.isLive && <span className="live-dot" />}
            {breakdown.isLive ? 'Bis Soll (+/-)' : '+/-'}
          </h3>
          <div className="kpi-val">
            {breakdown.presSecs > 0
              ? breakdown.isLive
                ? formatSignedHhMmSs(diffSecs)
                : formatSignedHhMm(diffSecs)
              : '-'}
          </div>
        </div>
      </div>
    </div>
  );
};
