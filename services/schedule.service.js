/**
 * Servicio de calendario operativo (Ventas Lunes–Viernes / Sorteo Viernes 19:00).
 * Usa explícitamente la zona horaria oficial de Ecuador (America/Guayaquil, UTC-5).
 */
const DAY_MAP = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };

function getNowInTimezone(timezone = 'America/Guayaquil') {
  const now = new Date();
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: timezone,
    weekday: 'short',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(now);

  const map = {};
  for (const p of parts) map[p.type] = p.value;
  return {
    now,
    dayOfWeek: DAY_MAP[map.weekday] ?? now.getDay(),
    hour: Number(map.hour) % 24,
    minute: Number(map.minute),
    year: Number(map.year),
    month: Number(map.month),
    day: Number(map.day),
  };
}

/**
 * Calcula si la ventana de ventas está abierta y cuánto falta para el próximo sorteo.
 */
export function getScheduleStatus(schedule = {}) {
  const tz = schedule.timezone || 'America/Guayaquil';
  const salesStart = Number.isInteger(schedule.salesStartDay) ? schedule.salesStartDay : 1; // Lunes
  const salesEnd = Number.isInteger(schedule.salesEndDay) ? schedule.salesEndDay : 5; // Viernes
  const cutoffHour = Number.isInteger(schedule.salesCutoffHour) ? schedule.salesCutoffHour : 18;
  const drawDay = Number.isInteger(schedule.drawDay) ? schedule.drawDay : 5; // Viernes
  const drawHour = Number.isInteger(schedule.drawHour) ? schedule.drawHour : 19;
  const drawMinute = Number.isInteger(schedule.drawMinute) ? schedule.drawMinute : 0;

  const cur = getNowInTimezone(tz);
  const inDayRange = cur.dayOfWeek >= salesStart && cur.dayOfWeek <= salesEnd;
  const beforeCutoff = cur.dayOfWeek < salesEnd || (cur.dayOfWeek === salesEnd && cur.hour < cutoffHour);
  const isSalesOpen = Boolean(schedule.enabled !== false && inDayRange && beforeCutoff);

  // Calcular minutos hasta el próximo sorteo (Ecuador UTC-5, sin horario de verano)
  let daysAhead = (drawDay - cur.dayOfWeek + 7) % 7;
  const minutesNow = cur.hour * 60 + cur.minute;
  const drawMinutes = drawHour * 60 + drawMinute;
  if (daysAhead === 0 && minutesNow >= drawMinutes) {
    daysAhead = 7;
  }
  const minutesRemaining = daysAhead * 1440 + (drawMinutes - minutesNow);
  const d = Math.floor(minutesRemaining / 1440);
  const h = Math.floor((minutesRemaining % 1440) / 60);
  const m = minutesRemaining % 60;

  let countdownText = '';
  if (d > 0) countdownText = `Faltan ${d} día(s), ${h} h ${m} min`;
  else if (h > 0) countdownText = `Faltan ${h} h ${m} min`;
  else countdownText = `Faltan ${Math.max(1, m)} min`;

  const isGameTimeWindow = cur.dayOfWeek === drawDay && minutesNow >= drawMinutes - 15 && minutesNow <= drawMinutes + 180;

  return {
    isSalesOpen,
    isGameTimeWindow,
    countdownText: isGameTimeWindow ? '¡Es hora del sorteo en vivo!' : countdownText,
    label: schedule.label || 'Ventas de lunes a viernes • Sorteo: viernes 19:00 (hora Ecuador)',
    cutoffLabel: `Cierre de ventas: viernes ${String(cutoffHour).padStart(2, '0')}:00`,
    drawLabel: `Viernes ${String(drawHour).padStart(2, '0')}:${String(drawMinute).padStart(2, '0')} (UTC-5)`,
  };
}
