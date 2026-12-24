/**
 * Motor de cálculo TAG. Los importes se expresan en centésimas de CLP.
 * Las fechas/horas son civiles de Chile continental, sin conversión UTC real.
 * No incluye datos tarifarios ni servicios de mapas.
 */
const DAY = 24 * 60;
const MINUTE_MS = 60_000;
const BANDS = new Set(["TBFP", "TBP", "TS", "FLAT"]);
const DAYS = new Set(["weekday", "saturday", "sunday", "holiday"]);

function fail(message) { throw new Error(message); }
function integer(value, label, min = 0) {
  if (!Number.isSafeInteger(value) || value < min) fail(label + " inválido");
  return value;
}
function dateText(date) {
  if (typeof date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(date)) fail("Fecha inválida");
  const ms = Date.parse(date + "T00:00:00Z");
  if (!Number.isFinite(ms) || new Date(ms).toISOString().slice(0, 10) !== date) fail("Fecha inválida: " + date);
  return date;
}
function minuteOfDay(time, allowEnd = false) {
  if (typeof time !== "string" || !/^\d{2}:\d{2}$/.test(time)) fail("Hora inválida");
  const [h, m] = time.split(":").map(Number);
  if (allowEnd && h === 24 && m === 0) return DAY;
  if (h > 23 || m > 59) fail("Hora inválida: " + time);
  return h * 60 + m;
}
function parseCivil(value) {
  if (typeof value !== "string" || value.length !== 16 || value[10] !== "T") fail("Fecha/hora esperada: AAAA-MM-DDTHH:mm");
  return Date.parse(dateText(value.slice(0,10)) + "T00:00:00Z") / MINUTE_MS + minuteOfDay(value.slice(11));
}
function civilText(minutes) {
  return new Date(minutes * MINUTE_MS).toISOString().slice(0,16);
}
function checkCoverage(date, period, label) {
  const from = dateText(period.validFrom);
  const to = dateText(period.validTo);
  if (from > to) fail("Vigencia invertida: " + label);
  return date >= from && date <= to;
}

/** Se exige un calendario verificable: un feriado no puede asumirse como día laboral. */
export function dayType(date, calendar) {
  dateText(date);
  if (!calendar || !Array.isArray(calendar.holidays) || !checkCoverage(date, calendar, "calendario")) {
    fail("Calendario de feriados sin cobertura para " + date);
  }
  for (const holiday of calendar.holidays) dateText(holiday);
  if (calendar.holidays.includes(date)) return "holiday";
  const d = new Date(date + "T00:00:00Z").getUTCDay();
  return d === 0 ? "sunday" : d === 6 ? "saturday" : "weekday";
}

/** Evalúa exclusivamente pórticos de tarifa fija por pasada con reglas verificadas. */
export function quotePass(portal, crossingCivil, category, calendar) {
  const absolute = parseCivil(crossingCivil);
  const date = civilText(absolute).slice(0,10);
  const time = minuteOfDay(crossingCivil.slice(11));
  if (!portal || portal.type !== "fixed_pass") fail("Tipo de cobro no soportado");
  if (!portal.id || !Array.isArray(portal.tariffPeriods)) fail("Definición de pórtico incompleta");
  const periods = portal.tariffPeriods.filter(p => checkCoverage(date, p, portal.id));
  if (periods.length !== 1) fail("Tarifa inexistente o ambigua para " + portal.id + " el " + date);
  const p = periods[0];
  if (typeof p.source !== "string" || !p.source.trim()) fail("Tarifa sin fuente: " + portal.id);
  const day = dayType(date, calendar);
  const usedDay = Object.hasOwn(p.dayAliases || {}, day) ? p.dayAliases[day] : day;
  if (!DAYS.has(usedDay)) fail("Tipo de día inválido: " + usedDay);
  if (!BANDS.has(p.defaultBand) || !Array.isArray(p.schedule)) fail("Reglas tarifarias incompletas: " + portal.id);
  const matches = [];
  for (const rule of p.schedule) {
    if (!Array.isArray(rule.days) || !rule.days.length || rule.days.some(d => !DAYS.has(d))) {
      fail("Días de regla inválidos: " + portal.id);
    }
    if (!BANDS.has(rule.band)) fail("Franja inválida: " + portal.id);
    const start = minuteOfDay(rule.start);
    const end = minuteOfDay(rule.end, true);
    if (end <= start) fail("Intervalo inválido; dividir intervalos que cruzan medianoche");
    if (rule.days.includes(usedDay) && time >= start && time < end) matches.push(rule.band);
  }
  if (new Set(matches).size > 1) fail("Reglas tarifarias superpuestas: " + portal.id);
  const band = matches[0] || p.defaultBand;
  const amount = p.rates?.[String(category)]?.[band];
  integer(amount, "Importe no disponible para " + portal.id + " / " + category + " / " + band);
  return {
    portalId: portal.id,
    portalName: portal.name || portal.id,
    concession: portal.concession || null,
    crossingCivil,
    dayType: day,
    tariffDayType: usedDay,
    band,
    amountHundredths: amount,
    source: p.source
  };
}

/**
 * route: [{portalId, offsetMinutes}]. Admite pórticos repetidos si se cruzan
 * más de una vez y exige orden cronológico. El desplazamiento se mide desde
 * la salida, no desde el pórtico anterior.
 */
export function quoteRoute({ portals, route, departureCivil, category, calendar }) {
  const start = parseCivil(departureCivil);
  if (!Array.isArray(portals) || !Array.isArray(route) || !route.length) fail("Seleccione al menos un pórtico");
  const byId = new Map();
  for (const portal of portals) {
    if (!portal?.id || byId.has(portal.id)) fail("Identificador de pórtico faltante o duplicado");
    byId.set(portal.id, portal);
  }
  let prior = 0;
  let total = 0;
  const passes = [];
  for (const pass of route) {
    const offset = integer(pass.offsetMinutes, "Minutos desde salida");
    if (offset < prior) fail("Los pórticos deben estar en orden cronológico");
    prior = offset;
    const portal = byId.get(pass.portalId);
    if (!portal) fail("Pórtico sin datos: " + pass.portalId);
    const crossingCivil = civilText(start + offset);
    const line = quotePass(portal, crossingCivil, category, calendar);
    total += line.amountHundredths;
    integer(total, "Importe total");
    passes.push({...line, offsetMinutes:offset});
  }
  return {departureCivil, category:String(category), passes, totalHundredths:total};
}

/**
 * Compara horas de salida para UNA ruta y los mismos desfases de tránsito.
 * Los horarios sin datos no se consideran candidatos de costo cero.
 * Se explicita una comparación incompleta cuando falta cobertura.
 */
export function optimizeDeparture({
  portals, route, category, calendar, earliestCivil, latestCivil, stepMinutes = 5
}) {
  const from = parseCivil(earliestCivil);
  const to = parseCivil(latestCivil);
  const step = integer(stepMinutes, "Intervalo de búsqueda", 1);
  if (to < from || to - from > DAY) fail("Ventana de optimización inválida (máximo 24 horas)");
  const valid = [];
  const unavailable = [];
  const times = [];
  for (let t = from; t <= to; t += step) times.push(t);
  if (times.at(-1) !== to) times.push(to);
  for (const t of times) {
    const departureCivil = civilText(t);
    try {
      const result = quoteRoute({portals, route, departureCivil, category, calendar});
      valid.push(result);
    } catch (error) {
      unavailable.push({departureCivil, reason:error.message});
    }
  }
  const minimum = valid.length ? Math.min(...valid.map(x => x.totalHundredths)) : null;
  const winners = minimum === null ? [] : valid.filter(x => x.totalHundredths === minimum);
  return {
    complete: unavailable.length === 0,
    evaluatedCount: times.length,
    minimumHundredths: minimum,
    bestDepartures: winners,
    candidates: valid,
    unavailable
  };
}
