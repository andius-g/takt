import React, { useRef, useState } from 'react';
import { AppSettings, DayRecord, DayStatus, KeypadRequest, SessionBlock } from './timeTracking';
import { getHolidayName } from './holidaysNiedersachsen';
import {
  computeGlzAmpel,
  DAY_FULL_MON_SUN,
  DAY_SHORT_MON_SUN,
  format2,
  formatSecsToHhMm,
  formatSecsToHhMmSs,
  formatTimePartsHM,
  getCalendarWeekInfo,
  getDateKey,
  getDayBreakdown,
  getDefaultStatusForDate,
  getMonday,
  getNowSecsOfDay,
  hasWeekendBooking,
  isEndAfterStart,
  parseDateKey,
  parseHhMmString,
  STATUS_LABELS,
} from './timeEngine';
import { safeVibrate } from './themeEngine';

interface Props {
  now: Date;
  settings: AppSettings;
  daysMap: Record<string, DayRecord>;
  weekOffset: number;
  onChangeWeekOffset: (offset: number) => void;
  onSaveDay: (dateKey: string, record: DayRecord) => void;
  onDeleteDay: (dateKey: string) => void;
  onOpenKeypad: (req: KeypadRequest) => void;
  onCloseKeypad: () => void;
}

const ALL_STATUSES: DayStatus[] = ['work', 'vacation', 'sick', 'holiday', 'free'];

export const WeekScreen: React.FC<Props> = ({
  now,
  settings,
  daysMap,
  weekOffset,
  onChangeWeekOffset,
  onSaveDay,
  onDeleteDay,
  onOpenKeypad,
  onCloseKeypad,
}) => {
  const todayStr = getDateKey(now);
  const nowSecs = getNowSecsOfDay(now);

  const refDate = new Date(now.getFullYear(), now.getMonth(), now.getDate() + weekOffset * 7, 12, 0, 0, 0);
  const kwInfo = getCalendarWeekInfo(refDate);
  const monday = getMonday(refDate);
  const sollSecsPerDay = settings.sollHours * 3600 + settings.sollMinutes * 60;
  const weekTotalSollSecs = sollSecsPerDay * 5;

  // Backfill modal state
  const [backfillOpen, setBackfillOpen] = useState(false);
  const satDate = new Date(monday);
  satDate.setDate(monday.getDate() + 5);
  const sunDate = new Date(monday);
  sunDate.setDate(monday.getDate() + 6);
  const satKey = getDateKey(satDate);
  const sunKey = getDateKey(sunDate);
  const [backfillDateVal, setBackfillDateVal] = useState(satKey);

  // Day editor modal state
  const [editingDateKey, setEditingDateKey] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState('');
  const [draft, setDraft] = useState<DayRecord | null>(null);
  const [editorTextDrafts, setEditorTextDrafts] = useState<Record<string, string>>({});

  // KW swipe bar gesture
  const kwSwipeStartX = useRef(0);

  const jumpToDateStr = (dateStr: string) => {
    if (!dateStr) return;
    const targetDate = parseDateKey(dateStr);
    const todayMon = getMonday(now);
    const targetMon = getMonday(targetDate);
    const diffWeeks = Math.round((targetMon.getTime() - todayMon.getTime()) / (7 * 86400000));
    onChangeWeekOffset(diffWeeks);
  };

  const openDayEditor = (dateKey: string, title: string, fallbackStatus: DayStatus) => {
    onCloseKeypad();
    const existing = daysMap[dateKey];
    let nextDraft: DayRecord;
    if (existing) {
      nextDraft = {
        ...existing,
        sessions: existing.sessions.map((s) => ({
          start: s.start ? { ...s.start } : null,
          end: s.end ? { ...s.end } : null,
        })),
      };
      if (nextDraft.status === 'free' && !hasWeekendBooking(nextDraft)) {
        nextDraft.status = 'work';
      }
    } else {
      nextDraft = {
        status: fallbackStatus,
        sessions: [],
        smokeCount: 0,
        smokeTotalMins: 0,
        dayFinalized: false,
      };
    }
    if (nextDraft.status === 'work' && nextDraft.sessions.length === 0) {
      nextDraft.sessions = [
        { start: { h: '07', m: '30', s: '00' }, end: { h: '16', m: '00', s: '00' } },
      ];
    }
    setEditingDateKey(dateKey);
    setEditingTitle(title);
    setDraft(nextDraft);
    setEditorTextDrafts({});
  };

  const openEditorForAnyDate = (dateStr: string) => {
    jumpToDateStr(dateStr);
    const dt = parseDateKey(dateStr);
    const dowIdx = (dt.getDay() + 6) % 7;
    const holiday = getHolidayName(dateStr);
    const title = `${DAY_FULL_MON_SUN[dowIdx]}, ${format2(dt.getDate())}.${format2(
      dt.getMonth() + 1
    )}.${dt.getFullYear()}`;
    openDayEditor(dateStr, title, holiday ? 'holiday' : 'work');
  };

  // Build rows Mo..So
  let weekCreditedSecs = 0;
  let isLiveNow = false;

  const weekRows = Array.from({ length: 7 }, (_, i) => {
    const currDate = new Date(monday);
    currDate.setDate(monday.getDate() + i);
    const dateKey = getDateKey(currDate);
    const dateShort = `${format2(currDate.getDate())}.${format2(currDate.getMonth() + 1)}.`;
    const holidayName = getHolidayName(dateKey);
    const isSaturday = i === 5;
    const isSunday = i === 6;

    const existing = daysMap[dateKey];
    const defaultStatus = getDefaultStatusForDate(dateKey);
    const saved: DayRecord = existing
      ? existing
      : {
          status: defaultStatus,
          sessions: [],
          smokeCount: 0,
          smokeTotalMins: 0,
          dayFinalized: false,
        };

    if (saved.status === 'work') {
      const bd = getDayBreakdown(
        saved,
        dateKey === todayStr && !saved.dayFinalized ? nowSecs : null,
        settings.smokeMinutesPerBreak
      );
      weekCreditedSecs += bd.netSecs;
      if (bd.isLive) isLiveNow = true;
    } else if (!isSaturday && !isSunday && ['vacation', 'sick', 'holiday'].includes(saved.status)) {
      weekCreditedSecs += sollSecsPerDay;
    }

    if (isSunday && !hasWeekendBooking(saved)) return null;

    const firstStart = saved.sessions[0]?.start || null;
    const lastEnd = saved.sessions[saved.sessions.length - 1]?.end || null;
    const hasStart = !!firstStart;
    const hasEnd = !!lastEnd;

    let middleContent: React.ReactNode;
    if (saved.status === 'work') {
      if (hasStart || hasEnd) {
        const sFmt = hasStart ? formatTimePartsHM(firstStart) : '--:--';
        const openLabel = saved.dayFinalized
          ? 'schluss'
          : dateKey === todayStr
          ? 'läuft...'
          : 'offen';
        const eFmt = hasEnd ? formatTimePartsHM(lastEnd) : openLabel;
        middleContent = (
          <div className="day-time-display">
            {sFmt} – {eFmt}
          </div>
        );
      } else {
        middleContent = <div className="day-time-display empty">--:-- – --:--</div>;
      }
    } else if (saved.status === 'holiday') {
      middleContent = <div className="day-status-note">🎉 {holidayName || 'Feiertag'}</div>;
    } else if (saved.status === 'vacation' || saved.status === 'sick') {
      middleContent = <div className="day-status-note">Soll gutgeschrieben</div>;
    } else {
      middleContent = (
        <div className="day-status-note">
          {isSaturday || isSunday ? 'Wochenende (frei)' : 'Gleitzeitabbau'}
        </div>
      );
    }

    const badges = [
      saved.smokeCount > 0 ? `🚬${saved.smokeCount}` : null,
      saved.sessions.length > 1 ? `⏸️${saved.sessions.length}` : null,
      saved.dayFinalized ? '✓' : null,
    ]
      .filter(Boolean)
      .join(' · ');

    const editorTitle = `${DAY_FULL_MON_SUN[i]}, ${dateShort}${currDate.getFullYear()}`;
    const editorFallback: DayStatus = holidayName
      ? 'holiday'
      : isSaturday
      ? 'work'
      : defaultStatus;

    return (
      <button
        key={dateKey}
        type="button"
        className={`week-row${dateKey === todayStr ? ' is-today' : ''}`}
        onClick={() => openDayEditor(dateKey, editorTitle, editorFallback)}
      >
        <div className="day-label">
          <strong>{DAY_SHORT_MON_SUN[i]}</strong>
          <span>
            {dateShort}
            {badges ? ` · ${badges}` : ''}
          </span>
        </div>
        {middleContent}
        <div className="status-badge-pill" data-status={saved.status}>
          {STATUS_LABELS[saved.status] || 'Arbeit'}
        </div>
      </button>
    );
  });

  const weekDiffSecs = weekCreditedSecs - weekTotalSollSecs;
  const weekSign = weekDiffSecs < 0 ? '-' : '+';
  const ampel = computeGlzAmpel(daysMap, settings, now);

  // Day editor helpers
  const editorHasInvalid =
    draft?.status === 'work' &&
    draft.sessions.some((b) => b.start && b.end && !isEndAfterStart(b.start, b.end));

  const updateDraftSessionField = (
    idx: number,
    field: 'start' | 'end',
    rawVal: string,
    finalized: boolean
  ) => {
    if (!draft) return;
    const key = `${idx}-${field}`;
    if (!finalized) {
      setEditorTextDrafts((prev) => ({ ...prev, [key]: rawVal }));
      return;
    }
    setEditorTextDrafts((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
    const parsed = rawVal.trim() ? parseHhMmString(rawVal) : null;
    const nextSessions: SessionBlock[] = draft.sessions.map((b, i) =>
      i === idx ? { ...b, [field]: parsed } : b
    );
    setDraft({ ...draft, sessions: nextSessions });
  };

  const handleSaveDraft = () => {
    onCloseKeypad();
    if (!editingDateKey || !draft) return;
    if (editorHasInvalid) {
      safeVibrate(12);
      return;
    }
    const isWork = draft.status === 'work';
    const validSessions = isWork ? draft.sessions.filter((b) => b.start && b.start.h !== '') : [];
    const cleaned: DayRecord = {
      status: draft.status,
      sessions: validSessions,
      smokeCount: isWork ? draft.smokeCount : 0,
      smokeTotalMins: isWork ? draft.smokeCount * settings.smokeMinutesPerBreak : 0,
      dayFinalized: Boolean(draft.dayFinalized),
    };

    const dt = parseDateKey(editingDateKey);
    const isWeekend = dt.getDay() === 0 || dt.getDay() === 6;
    if (isWeekend && !hasWeekendBooking(cleaned)) {
      onDeleteDay(editingDateKey);
    } else {
      onSaveDay(editingDateKey, cleaned);
    }
    setEditingDateKey(null);
    setDraft(null);
  };

  const handleResetDay = () => {
    onCloseKeypad();
    if (!editingDateKey) return;
    onDeleteDay(editingDateKey);
    setEditingDateKey(null);
    setDraft(null);
  };

  return (
    <>
      <div className="feature-section" style={{ padding: '11px 12px 12px' }}>
        <div className="week-window-card">
          <div className="week-days-list">{weekRows}</div>
          <button
            type="button"
            className="btn-add-day-entry"
            onClick={() => {
              setBackfillDateVal(satKey);
              setBackfillOpen(true);
            }}
          >
            <span>+ Tag / Wochenende nachtragen</span>
          </button>
        </div>

        <div className="week-switcher-row">
          <div
            className="kw-merged-swipebar"
            onTouchStart={(e) => {
              if (e.touches.length === 1) kwSwipeStartX.current = e.touches[0].clientX;
            }}
            onTouchEnd={(e) => {
              if (e.changedTouches.length !== 1) return;
              const dx = e.changedTouches[0].clientX - kwSwipeStartX.current;
              if (Math.abs(dx) > 36) {
                safeVibrate(10);
                onChangeWeekOffset(weekOffset + (dx < 0 ? 1 : -1));
              }
            }}
          >
            <button
              type="button"
              className="kw-edge-zone kw-edge-prev"
              onClick={() => {
                safeVibrate(8);
                onChangeWeekOffset(weekOffset - 1);
              }}
            >
              ‹ Vorherige
            </button>
            <button
              type="button"
              className="kw-center-zone"
              onClick={() => onChangeWeekOffset(0)}
              title="Zur aktuellen Woche"
            >
              KW {kwInfo.week} · {kwInfo.year}
            </button>
            <button
              type="button"
              className="kw-edge-zone kw-edge-next"
              onClick={() => {
                safeVibrate(8);
                onChangeWeekOffset(weekOffset + 1);
              }}
            >
              Nächste ›
            </button>
          </div>

          <div className="date-jump-wrap">
            <div className="btn-date-jump" aria-hidden="true">
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <rect x="3" y="4" width="18" height="18" rx="2" ry="2" />
                <line x1="16" y1="2" x2="16" y2="6" />
                <line x1="8" y1="2" x2="8" y2="6" />
                <line x1="3" y1="10" x2="21" y2="10" />
              </svg>
            </div>
            <input
              type="date"
              className="hidden-date-picker"
              value={getDateKey(refDate)}
              aria-label="Datum auswählen"
              onChange={(e) => jumpToDateStr(e.target.value)}
            />
          </div>
        </div>

        <div className="output-decimal-container">
          <div className="output-decimal" style={{ padding: '8px' }}>
            <h3>
              {isLiveNow && <span className="live-dot" />}
              {isLiveNow ? 'Geleistet (Live)' : 'Geleistet (Ist)'}
            </h3>
            <div className="kpi-val">
              {isLiveNow
                ? formatSecsToHhMmSs(weekCreditedSecs)
                : `${formatSecsToHhMm(weekCreditedSecs)} h`}
            </div>
          </div>

          <div className="output-decimal" style={{ padding: '8px' }}>
            <h3>
              {isLiveNow && <span className="live-dot" />}
              Wochen-Saldo
            </h3>
            <div className="kpi-val">
              {isLiveNow
                ? `${weekSign}${formatSecsToHhMmSs(Math.abs(weekDiffSecs))}`
                : `${weekSign}${formatSecsToHhMm(Math.abs(weekDiffSecs))} h`}
            </div>
          </div>
        </div>

        <div className="glz-pill-wrap">
          <div className={`glz-pill ampel-${ampel.level}`}>
            <span className="glz-dot" />
            <span>{ampel.formattedPill}</span>
          </div>
        </div>
      </div>

      {/* BACKFILL MODAL */}
      {backfillOpen && (
        <div
          className="modal-overlay"
          onClick={(e) => {
            if (e.target === e.currentTarget) setBackfillOpen(false);
          }}
        >
          <div className="modal-content">
            <button
              type="button"
              className="close-btn"
              aria-label="Schließen"
              onClick={() => setBackfillOpen(false)}
            >
              ×
            </button>
            <h2 style={{ margin: '0 0 12px', fontSize: '1.2em', fontWeight: 800 }}>
              Tag nachtragen
            </h2>

            <div className="weekend-quick-grid">
              <button
                type="button"
                className="btn-weekend-quick"
                onClick={() => {
                  setBackfillOpen(false);
                  openEditorForAnyDate(satKey);
                }}
              >
                Samstag
                <div style={{ fontSize: '0.78em', opacity: 0.75, marginTop: 2 }}>
                  {format2(satDate.getDate())}.{format2(satDate.getMonth() + 1)}.
                  {satDate.getFullYear()}
                </div>
              </button>
              <button
                type="button"
                className="btn-weekend-quick"
                onClick={() => {
                  setBackfillOpen(false);
                  openEditorForAnyDate(sunKey);
                }}
              >
                Sonntag
                <div style={{ fontSize: '0.78em', opacity: 0.75, marginTop: 2 }}>
                  {format2(sunDate.getDate())}.{format2(sunDate.getMonth() + 1)}.
                  {sunDate.getFullYear()}
                </div>
              </button>
            </div>

            <div className="settings-group">
              <label style={{ display: 'block', fontSize: '0.84em', fontWeight: 700, marginBottom: 4 }}>
                Beliebiges Datum wählen
              </label>
              <input
                type="date"
                className="text-input-full"
                value={backfillDateVal}
                onChange={(e) => setBackfillDateVal(e.target.value)}
              />
            </div>

            <button
              type="button"
              className="settings-save"
              onClick={() => {
                if (!backfillDateVal) return;
                setBackfillOpen(false);
                openEditorForAnyDate(backfillDateVal);
              }}
            >
              Tag öffnen
            </button>
          </div>
        </div>
      )}

      {/* DAY EDITOR MODAL */}
      {editingDateKey && draft && (
        <div
          className="modal-overlay"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              onCloseKeypad();
              setEditingDateKey(null);
              setDraft(null);
            }
          }}
        >
          <div className="modal-content">
            <button
              type="button"
              className="close-btn"
              aria-label="Schließen"
              onClick={() => {
                onCloseKeypad();
                setEditingDateKey(null);
                setDraft(null);
              }}
            >
              ×
            </button>
            <h2 style={{ margin: '0 0 12px', fontSize: '1.15em', fontWeight: 800 }}>
              {editingTitle}
            </h2>

            <div className="day-status-grid">
              {ALL_STATUSES.map((st) => (
                <button
                  key={st}
                  type="button"
                  className={`day-status-chip${draft.status === st ? ' selected' : ''}`}
                  onClick={() => {
                    onCloseKeypad();
                    const nextSessions =
                      st === 'work' && draft.sessions.length === 0
                        ? [{ start: { h: '07', m: '30', s: '00' }, end: { h: '16', m: '00', s: '00' } }]
                        : draft.sessions;
                    setDraft({ ...draft, status: st, sessions: nextSessions });
                  }}
                >
                  {STATUS_LABELS[st]}
                </button>
              ))}
            </div>

            {draft.status === 'work' && (
              <div>
                {draft.sessions.map((blk, idx) => {
                  const sKey = `${idx}-start`;
                  const eKey = `${idx}-end`;
                  const startVal = editorTextDrafts[sKey] ?? formatTimePartsHM(blk.start);
                  const endVal = editorTextDrafts[eKey] ?? formatTimePartsHM(blk.end);
                  const invalid = !!(blk.start && blk.end && !isEndAfterStart(blk.start, blk.end));

                  return (
                    <div key={idx} className="editor-block-card">
                      <div className="editor-block-header">
                        <span>Zeitblock #{idx + 1}</span>
                        {draft.sessions.length > 1 && (
                          <button
                            type="button"
                            className="editor-block-del"
                            onClick={() => {
                              onCloseKeypad();
                              setDraft({
                                ...draft,
                                sessions: draft.sessions.filter((_, i) => i !== idx),
                              });
                            }}
                          >
                            Entfernen
                          </button>
                        )}
                      </div>

                      <div className="editor-time-row">
                        <div className="editor-time-col">
                          <span className="lbl">Kommen</span>
                          <input
                            type="text"
                            className="editor-hhmm-input"
                            placeholder="hh:mm"
                            value={startVal}
                            readOnly={settings.keyboardMode === 'app'}
                            inputMode={settings.keyboardMode === 'app' ? 'none' : 'numeric'}
                            onPointerDown={(e) => {
                              if (settings.keyboardMode === 'app') {
                                e.preventDefault();
                                onOpenKeypad({
                                  mode: 'hhmm',
                                  label: `#${idx + 1} Kommen (hh:mm)`,
                                  initialValue: formatTimePartsHM(blk.start),
                                  onChange: (val, fin) => updateDraftSessionField(idx, 'start', val, fin),
                                  onEnter: () => {
                                    onOpenKeypad({
                                      mode: 'hhmm',
                                      label: `#${idx + 1} Gehen (hh:mm)`,
                                      initialValue: formatTimePartsHM(blk.end),
                                      onChange: (val, fin) => updateDraftSessionField(idx, 'end', val, fin),
                                    });
                                  },
                                });
                              }
                            }}
                            onChange={(e) =>
                              settings.keyboardMode === 'system' &&
                              updateDraftSessionField(idx, 'start', e.target.value, false)
                            }
                            onBlur={(e) =>
                              settings.keyboardMode === 'system' &&
                              updateDraftSessionField(idx, 'start', e.target.value, true)
                            }
                          />
                        </div>

                        <div className="editor-time-col">
                          <span className="lbl">Gehen</span>
                          <input
                            type="text"
                            className={`editor-hhmm-input${invalid ? ' is-invalid' : ''}`}
                            placeholder="hh:mm"
                            value={endVal}
                            readOnly={settings.keyboardMode === 'app'}
                            inputMode={settings.keyboardMode === 'app' ? 'none' : 'numeric'}
                            onPointerDown={(e) => {
                              if (settings.keyboardMode === 'app') {
                                e.preventDefault();
                                onOpenKeypad({
                                  mode: 'hhmm',
                                  label: `#${idx + 1} Gehen (hh:mm)`,
                                  initialValue: formatTimePartsHM(blk.end),
                                  onChange: (val, fin) => updateDraftSessionField(idx, 'end', val, fin),
                                });
                              }
                            }}
                            onChange={(e) =>
                              settings.keyboardMode === 'system' &&
                              updateDraftSessionField(idx, 'end', e.target.value, false)
                            }
                            onBlur={(e) =>
                              settings.keyboardMode === 'system' &&
                              updateDraftSessionField(idx, 'end', e.target.value, true)
                            }
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}

                {editorHasInvalid && (
                  <div className="clock-validation-hint">Gehen muss größer sein als Kommen</div>
                )}

                <button
                  type="button"
                  className="btn-add-block-full"
                  onClick={() => {
                    onCloseKeypad();
                    setDraft({
                      ...draft,
                      sessions: [...draft.sessions, { start: null, end: null }],
                    });
                  }}
                >
                  + Weiteren Zeitblock hinzufügen
                </button>

                <div className="editor-smoke-bar">
                  <span style={{ fontWeight: 700, fontSize: '0.88em' }}>🚬 Raucherpausen</span>
                  <div className="editor-smoke-btns">
                    <button
                      type="button"
                      className="big-step-btn"
                      onClick={() =>
                        setDraft({ ...draft, smokeCount: Math.max(0, draft.smokeCount - 1) })
                      }
                    >
                      −
                    </button>
                    <strong style={{ minWidth: 32, textAlign: 'center' }}>{draft.smokeCount}×</strong>
                    <button
                      type="button"
                      className="big-step-btn"
                      onClick={() =>
                        setDraft({ ...draft, smokeCount: Math.min(50, draft.smokeCount + 1) })
                      }
                    >
                      +
                    </button>
                  </div>
                </div>
              </div>
            )}

            <button type="button" className="btn-reset-day" onClick={handleResetDay}>
              Tag zurücksetzen
            </button>
            <button type="button" className="settings-save" onClick={handleSaveDraft}>
              Speichern
            </button>
          </div>
        </div>
      )}
    </>
  );
};
