import React, { useEffect, useState } from 'react';
import { KeypadRequest } from './timeTracking';
import { format2, parseHhMmString } from './timeEngine';
import { safeVibrate } from './themeEngine';

interface Props {
  request: KeypadRequest | null;
  onClose: () => void;
}

function formatLiveHhMmDigits(digits: string): string {
  const clean = digits.replace(/\D/g, '').slice(0, 4);
  if (!clean) return '';
  if (clean.length === 1) return `${clean}_:__`;
  if (clean.length === 2) return `${clean}:__`;
  if (clean.length === 3) return `${clean.slice(0, 2)}:${clean[2]}_`;
  return `${clean.slice(0, 2)}:${clean.slice(2, 4)}`;
}

function finalizeHhMmDigits(digits: string): string | null {
  const clean = digits.replace(/\D/g, '').slice(0, 4);
  if (!clean) return '';
  let h = 0;
  let m = 0;
  if (clean.length <= 2) {
    h = parseInt(clean, 10);
    m = 0;
  } else if (clean.length === 3) {
    h = parseInt(clean.slice(0, 2), 10);
    m = parseInt(clean[2], 10) * 10;
  } else {
    h = parseInt(clean.slice(0, 2), 10);
    m = parseInt(clean.slice(2, 4), 10);
  }
  if (h < 0 || h > 23 || m < 0 || m > 59) return null;
  return `${format2(h)}:${format2(m)}`;
}

export const CustomKeypad: React.FC<Props> = ({ request, onClose }) => {
  const [buffer, setBuffer] = useState('');
  const [fresh, setFresh] = useState(true);

  useEffect(() => {
    if (!request) return;
    if (request.mode === 'hhmm') {
      const parsed = parseHhMmString(request.initialValue);
      setBuffer(parsed ? `${parsed.h}${parsed.m}` : '');
    } else {
      setBuffer((request.initialValue || '').trim());
    }
    setFresh(true);
  }, [request]);

  if (!request) return null;

  const commitAndClose = () => {
    safeVibrate(4);
    if (request.mode === 'hhmm' && buffer) {
      const fin = finalizeHhMmDigits(buffer);
      request.onChange(fin ?? '', true);
    } else {
      request.onChange(buffer, true);
    }
    onClose();
  };

  const handlePress = (action: string) => {
    safeVibrate(4);

    if (request.mode === 'hhmm') {
      if (/^[0-9]$/.test(action)) {
        const candidate = fresh || buffer.length >= 4 ? action : buffer + action;
        let nextBuf = buffer;
        if (candidate.length === 1 && parseInt(candidate, 10) > 2) {
          nextBuf = '0' + candidate;
        } else if (candidate.length === 2 && parseInt(candidate, 10) > 23) {
          return;
        } else if (candidate.length === 3 && parseInt(candidate[2], 10) > 5) {
          return;
        } else if (candidate.length === 4 && finalizeHhMmDigits(candidate) === null) {
          return;
        } else {
          nextBuf = candidate;
        }
        setBuffer(nextBuf);
        setFresh(false);
        request.onChange(formatLiveHhMmDigits(nextBuf), nextBuf.length === 4);
      } else if (action === 'del') {
        const nextBuf = buffer.slice(0, -1);
        setBuffer(nextBuf);
        setFresh(false);
        request.onChange(nextBuf ? formatLiveHhMmDigits(nextBuf) : '', false);
      } else if (action === '-' || action === '+') {
        const delta = action === '-' ? -15 : 15;
        const parsed = parseHhMmString(formatLiveHhMmDigits(buffer)) ||
          parseHhMmString(request.initialValue) || { h: '08', m: '00', s: '00' };
        const total = Math.min(
          23 * 60 + 59,
          Math.max(0, parseInt(parsed.h, 10) * 60 + parseInt(parsed.m, 10) + delta)
        );
        const nh = format2(Math.floor(total / 60));
        const nm = format2(total % 60);
        setBuffer(`${nh}${nm}`);
        setFresh(false);
        request.onChange(`${nh}:${nm}`, true);
      } else if (action === 'enter') {
        if (buffer) {
          const fin = finalizeHhMmDigits(buffer);
          request.onChange(fin ?? '', true);
        } else {
          request.onChange('', true);
        }
        if (request.onEnter) {
          request.onEnter();
        } else {
          onClose();
        }
      }
      return;
    }

    // Numeric mode
    if (/^[0-9]$/.test(action)) {
      const nextBuf = fresh ? action : buffer === '0' ? action : buffer + action;
      setBuffer(nextBuf);
      setFresh(false);
      request.onChange(nextBuf, false);
    } else if (action === ',' || action === '.') {
      if (!request.allowDecimal) return;
      let nextBuf = buffer;
      if (fresh) nextBuf = '0,';
      else if (!buffer.includes(',') && !buffer.includes('.')) {
        nextBuf = buffer === '' || buffer === '-' ? buffer + '0,' : buffer + ',';
      }
      setBuffer(nextBuf);
      setFresh(false);
      request.onChange(nextBuf, false);
    } else if (action === 'del') {
      const nextBuf = buffer.slice(0, -1);
      setBuffer(nextBuf);
      setFresh(false);
      request.onChange(nextBuf, false);
    } else if (action === '-' || action === '+') {
      if (request.allowNegative && (fresh || buffer === '') && action === '-') {
        setBuffer('-');
        setFresh(false);
        request.onChange('-', false);
        return;
      }
      const rawVal = buffer !== '' ? buffer : request.initialValue || '0';
      let num = parseFloat(String(rawVal).replace(',', '.'));
      if (Number.isNaN(num)) num = 0;
      const step = request.step || 1;
      num = Math.round((num + (action === '-' ? -step : step)) * 100) / 100;
      if (!request.allowNegative && num < 0) num = 0;
      if (request.min !== undefined && num < request.min) num = request.min;
      if (request.max !== undefined && num > request.max) num = request.max;
      const formatted = String(num).replace('.', ',');
      setBuffer(formatted);
      setFresh(false);
      request.onChange(formatted, false);
    } else if (action === 'enter') {
      request.onChange(buffer, true);
      if (request.onEnter) request.onEnter();
      else onClose();
    }
  };

  return (
    <div
      className="custom-keypad-sheet"
      role="region"
      aria-label="Zahlentastatur"
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className="keypad-topbar">
        <span className="keypad-target-badge">{request.label}</span>
        <button type="button" className="keypad-close-btn" onClick={commitAndClose}>
          Fertig
        </button>
      </div>
      <div className="keypad-grid">
        {['1', '2', '3'].map((d) => (
          <button key={d} type="button" className="kp-key" onClick={() => handlePress(d)}>
            {d}
          </button>
        ))}
        <button type="button" className="kp-key kp-op" onClick={() => handlePress('-')}>
          −
        </button>

        {['4', '5', '6'].map((d) => (
          <button key={d} type="button" className="kp-key" onClick={() => handlePress(d)}>
            {d}
          </button>
        ))}
        <button type="button" className="kp-key kp-op" onClick={() => handlePress('+')}>
          +
        </button>

        {['7', '8', '9'].map((d) => (
          <button key={d} type="button" className="kp-key" onClick={() => handlePress(d)}>
            {d}
          </button>
        ))}
        <button type="button" className="kp-key kp-del" aria-label="Löschen" onClick={() => handlePress('del')}>
          ⌫
        </button>

        <button type="button" className="kp-key kp-op" onClick={() => handlePress(',')}>
          ,
        </button>
        <button type="button" className="kp-key" onClick={() => handlePress('0')}>
          0
        </button>
        <button type="button" className="kp-key kp-op" onClick={() => handlePress('.')}>
          .
        </button>
        <button type="button" className="kp-key kp-enter" aria-label="Enter" onClick={() => handlePress('enter')}>
          ↵
        </button>
      </div>
    </div>
  );
};
