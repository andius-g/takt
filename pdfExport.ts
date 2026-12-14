import { jsPDF } from 'jspdf';
import { AppSettings, DayRecord } from './timeTracking';
import { getHolidayName } from './holidaysNiedersachsen';
import {
  format2,
  formatTimePartsHM,
  getDayBreakdown,
  getDefaultStatusForDate,
  STATUS_LABELS,
} from './timeEngine';

const MONTH_NAMES = [
  'Januar',
  'Februar',
  'März',
  'April',
  'Mai',
  'Juni',
  'Juli',
  'August',
  'September',
  'Oktober',
  'November',
  'Dezember',
];

const DAY_SHORT_SUN_SAT = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];

export function generateMonthlyPdf(
  yearNum: number,
  monthNum: number, // 1..12
  settings: AppSettings,
  daysMap: Record<string, DayRecord>,
  overrideUserName?: string
): void {
  const activeUserName = (overrideUserName ?? settings.userName).trim();
  const daysInMonth = new Date(yearNum, monthNum, 0).getDate();
  const sollSecsPerDay = settings.sollHours * 3600 + settings.sollMinutes * 60;

  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text(`Arbeitszeitnachweis – ${MONTH_NAMES[monthNum - 1]} ${yearNum}`, 14, 17);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(`Mitarbeiter: ${activeUserName || '__________________________'}`, 14, 24, {
    maxWidth: 116,
  });
  doc.text(
    `Tagessoll (Mo–Fr): ${format2(settings.sollHours)}:${format2(settings.sollMinutes)} h`,
    135,
    24
  );
  doc.setDrawColor(120, 120, 120);
  doc.setLineWidth(0.3);
  doc.line(14, 27, 196, 27);

  let y = 33;
  const rowH = 6.2;
  const cols = [
    { label: 'Datum', x: 15 },
    { label: 'Tag', x: 36 },
    { label: 'Status', x: 48 },
    { label: 'Kommen', x: 78 },
    { label: 'Gehen', x: 98 },
    { label: 'Pause', x: 118 },
    { label: 'Ist (Std)', x: 142 },
    { label: 'Saldo', x: 168 },
  ];

  const drawTableHeader = () => {
    doc.setFillColor(235, 240, 245);
    doc.rect(14, y - 4.3, 182, rowH, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.8);
    cols.forEach((c) => doc.text(c.label, c.x, y));
    y += rowH;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
  };

  drawTableHeader();

  const fmtHM = (s: number) =>
    `${format2(Math.floor(Math.abs(s) / 3600))}:${format2(Math.floor((Math.abs(s) % 3600) / 60))}`;
  const fmtSignedHM = (s: number) => `${s < 0 ? '-' : '+'}${fmtHM(s)}`;

  let monthSollSecs = 0;
  let monthCreditedSecs = 0;

  for (let d = 1; d <= daysInMonth; d++) {
    if (y > 268) {
      doc.addPage();
      y = 20;
      drawTableHeader();
    }

    const dt = new Date(yearNum, monthNum - 1, d);
    const dow = dt.getDay();
    const isWeekend = dow === 0 || dow === 6;
    const dateStr = `${yearNum}-${format2(monthNum)}-${format2(d)}`;
    const dateDe = `${format2(d)}.${format2(monthNum)}.${yearNum}`;
    const holidayName = getHolidayName(dateStr);

    const existing = daysMap[dateStr];
    const saved: DayRecord = existing
      ? existing
      : {
          status: getDefaultStatusForDate(dateStr),
          sessions: [],
          smokeCount: 0,
          smokeTotalMins: 0,
          dayFinalized: false,
        };

    if (isWeekend) {
      doc.setFillColor(246, 246, 246);
      doc.rect(14, y - 4.3, 182, rowH, 'F');
    }

    const daySoll = isWeekend ? 0 : sollSecsPerDay;
    monthSollSecs += daySoll;

    let statusText = STATUS_LABELS[saved.status] || 'Arbeit';
    if (saved.status === 'holiday' && holidayName) {
      statusText = holidayName.length > 15 ? holidayName.slice(0, 14) + '.' : holidayName;
    }

    let startTxt = '-';
    let endTxt = '-';
    let pauseTxt = '-';
    let istTxt = '00:00';
    let dayCredited = 0;

    if (saved.status === 'work') {
      const firstS = saved.sessions[0]?.start;
      const lastE = saved.sessions[saved.sessions.length - 1]?.end;
      if (firstS) startTxt = formatTimePartsHM(firstS);
      if (lastE) endTxt = formatTimePartsHM(lastE);
      if (saved.sessions.length > 1) endTxt += ` (${saved.sessions.length}×)`;

      const breakdown = getDayBreakdown(saved, null, settings.smokeMinutesPerBreak);
      if (breakdown.presSecs > 0) {
        pauseTxt = `${Math.round(breakdown.deductSecs / 60)} min`;
        istTxt = fmtHM(breakdown.netSecs);
        dayCredited = breakdown.netSecs;
      }
    } else if (saved.status === 'vacation' || saved.status === 'sick' || saved.status === 'holiday') {
      dayCredited = daySoll;
      istTxt = fmtHM(dayCredited);
    }

    monthCreditedSecs += dayCredited;
    const daySaldo = dayCredited - daySoll;
    const saldoTxt = daySoll === 0 && dayCredited === 0 ? '-' : fmtSignedHM(daySaldo);

    doc.text(dateDe, cols[0].x, y);
    doc.text(DAY_SHORT_SUN_SAT[dow], cols[1].x, y);
    doc.text(statusText, cols[2].x, y);
    doc.text(startTxt, cols[3].x, y);
    doc.text(endTxt, cols[4].x, y);
    doc.text(pauseTxt, cols[5].x, y);
    doc.text(istTxt, cols[6].x, y);
    doc.text(saldoTxt, cols[7].x, y);

    doc.setDrawColor(225, 225, 225);
    doc.line(14, y + 1.5, 196, y + 1.5);
    y += rowH;
  }

  if (y > 260) {
    doc.addPage();
    y = 22;
  }

  y += 2;
  const monthSaldoSecs = monthCreditedSecs - monthSollSecs;
  doc.setFillColor(235, 240, 245);
  doc.rect(14, y - 4.5, 182, 8, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.text(
    `Monatssumme:   Soll: ${fmtHM(monthSollSecs)} h   |   Ist: ${fmtHM(monthCreditedSecs)} h (${(monthCreditedSecs / 3600).toFixed(2).replace('.', ',')} dez.)   |   Saldo: ${fmtSignedHM(monthSaldoSecs)} h (${(monthSaldoSecs / 3600).toFixed(2).replace('.', ',')})`,
    16,
    y + 0.5,
    { maxWidth: 178 }
  );

  y += 16;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.line(14, y, 85, y);
  doc.text('Datum, Unterschrift Mitarbeiter', 14, y + 4.5);
  doc.line(120, y, 196, y);
  doc.text('Datum, Unterschrift Vorgesetzter', 120, y + 4.5);

  const safeName = (activeUserName || 'Stundenzettel').replace(/[^a-zA-Z0-9äöüÄÖÜß_-]/g, '_');
  doc.save(`Stundenzettel_${yearNum}-${format2(monthNum)}_${safeName}.pdf`);
}
