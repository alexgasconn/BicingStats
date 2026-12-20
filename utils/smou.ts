import * as XLSX from 'xlsx';
import { parseCSV } from './parser.ts';
import type { TripStations } from '../types';

const API = 'https://api.bsmsa.eu/ext/srvl/bsm/maas/app/v5';
const MAX_RESULTS = 1000;
const MAX_CONCURRENT_REQUESTS = 6;

type Interval = { start: number; end: number };
type Ticket = {
  ticketId: number | string;
  startDate?: string;
  stopDate?: string;
  plateNumber?: string;
  parkTime?: number;
};

class SmouError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function request(url: string, init: RequestInit, operation: string): Promise<Response> {
  const response = await fetch(url, { ...init, cache: 'no-store', credentials: 'omit' });
  if (!response.ok) {
    if (response.status === 401 || response.status === 403) {
      throw new Error("Smou ha rebutjat l'accés o la sessió ha caducat. Revisa les credencials i torna-ho a provar.");
    }
    throw new SmouError(`Smou ha retornat un error (${response.status}) ${operation}. Torna-ho a provar més tard.`, response.status);
  }
  return response;
}

function parameters(interval: Interval): URLSearchParams {
  return new URLSearchParams({
    max: String(MAX_RESULTS),
    startDateMin: new Date(interval.start).toISOString(),
    startDateMax: new Date(interval.end).toISOString(),
    services: '4',
  });
}

function sameTickets(parent: Map<string, Ticket>, left: Map<string, Ticket>, right: Map<string, Ticket>): boolean {
  const combined = new Set([...left.keys(), ...right.keys()]);
  return combined.size === parent.size && [...combined].every(id => parent.has(id));
}

function fallbackCsv(tickets: Map<string, Ticket>): string {
  const formatter = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  });
  const formatDate = (value: string) => formatter.format(new Date(value)).replace(',', '');
  const rows: (string | number)[][] = [['Número liquidació', 'Data inici', 'Data fi', 'Matrícula', 'Unitats', 'Import']];
  for (const [id, ticket] of tickets) {
    if (!/^\d+$/.test(id) || typeof ticket.plateNumber !== 'string' || !/^\d+$/.test(ticket.plateNumber) ||
        typeof ticket.startDate !== 'string' || !Number.isFinite(Date.parse(ticket.startDate)) ||
        typeof ticket.stopDate !== 'string' || !Number.isFinite(Date.parse(ticket.stopDate)) ||
        typeof ticket.parkTime !== 'number' || !Number.isFinite(ticket.parkTime) || ticket.parkTime < 0) {
      throw new Error("Smou ha retornat un trajecte que no es pot importar amb seguretat.");
    }
    rows.push([id, formatDate(ticket.startDate), formatDate(ticket.stopDate), ticket.plateNumber,
      Math.floor(ticket.parkTime / 60), 'N/D']);
  }
  return XLSX.utils.sheet_to_csv(XLSX.utils.aoa_to_sheet(rows));
}

export async function importSmou(
  email: string,
  password: string,
  from: Date,
  to: Date,
  onProgress: (percent: number) => void,
): Promise<{ contents: string[]; unknownCosts: number; details: Record<string, TripStations>; missingDetails: number }> {
  if (!Number.isFinite(from.getTime()) || !Number.isFinite(to.getTime()) || from > to) {
    throw new Error("L'interval de dates de la importació no és vàlid.");
  }
  onProgress(0);
  const auth = await request(`${API}/oauth/token`, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${btoa('web:secret')}`,
      'Content-Type': 'application/x-www-form-urlencoded',
      Accept: 'application/json',
      'x-app-version': 'zu_smou-6.0.0',
    },
    body: new URLSearchParams({ client_id: 'web', grant_type: 'password', username: email, password }),
  }, "en iniciar la sessió");
  const login: unknown = await auth.json();
  if (!login || typeof login !== 'object' || !('access_token' in login) ||
      typeof login.access_token !== 'string' || !login.access_token) {
    throw new Error("Smou no ha retornat una sessió vàlida.");
  }
  const headers = { Authorization: `Bearer ${login.access_token}`, 'x-app-version': 'zu_smou-6.0.0' };
  const controller = new AbortController();
  let activeRequests = 0;
  const waiting: Array<() => void> = [];

  async function limited<T>(operation: () => Promise<T>): Promise<T> {
    if (activeRequests >= MAX_CONCURRENT_REQUESTS) {
      await new Promise<void>(resolve => waiting.push(resolve));
    } else {
      activeRequests++;
    }
    try {
      if (controller.signal.aborted) throw new DOMException('Aborted', 'AbortError');
      return await operation();
    } finally {
      const next = waiting.shift();
      if (next) next();
      else activeRequests--;
    }
  }

  async function getTickets(interval: Interval): Promise<Map<string, Ticket>> {
    const data: unknown = await limited(async () => {
      const response = await request(`${API}/tickets?${parameters(interval)}`, {
        headers: { ...headers, Accept: 'application/json' }, signal: controller.signal,
      }, "en consultar els trajectes");
      return response.json();
    });
    if (!Array.isArray(data) || data.some((ticket: Ticket) =>
      !ticket || (typeof ticket.ticketId !== 'number' && typeof ticket.ticketId !== 'string'))) {
      throw new Error("Smou ha retornat una llista de trajectes inesperada.");
    }
    const tickets = new Map<string, Ticket>(data.map((ticket: Ticket) => [String(ticket.ticketId), ticket]));
    if (tickets.size !== data.length) throw new Error("Smou ha retornat trajectes duplicats en una mateixa consulta.");
    return tickets;
  }

  let covered = 0;
  let unknownCosts = 0;
  const total = to.getTime() - from.getTime() + 1;
  function finish(interval: Interval) {
    covered += interval.end - interval.start + 1;
    onProgress(Math.min(90, Math.floor(covered / total * 90)));
  }

  async function collect(interval: Interval, parent?: Map<string, Ticket>): Promise<string[]> {
    const tickets = parent ?? await getTickets(interval);
    if (interval.start >= interval.end) {
      throw new Error("No s'ha pogut verificar que Smou hagi retornat tots els trajectes.");
    }
    const middle = Math.floor((interval.start + interval.end) / 2);
    const left = { start: interval.start, end: middle };
    const right = { start: middle + 1, end: interval.end };
    const [leftTickets, rightTickets] = await Promise.all([getTickets(left), getTickets(right)]);
    const complete = tickets.size < MAX_RESULTS && sameTickets(tickets, leftTickets, rightTickets);

    if (complete && tickets.size === 0) {
      finish(interval);
      return [];
    }
    if (complete) {
      const query = parameters(interval);
      query.set('locale', 'ca');
      try {
        const bytes = await limited(async () => {
          const response = await request(`${API}/tickets/xls?${query}`, {
            headers: { ...headers, Accept: 'application/vnd.ms-excel' }, signal: controller.signal,
          }, "en descarregar l'Excel");
          return response.arrayBuffer();
        });
        const workbook = XLSX.read(bytes, { type: 'array' });
        if (workbook.SheetNames.length === 0) throw new Error("Smou ha retornat un Excel buit.");
        const csv = XLSX.utils.sheet_to_csv(workbook.Sheets[workbook.SheetNames[0]]);
        if (parseCSV(csv).length === tickets.size) {
          finish(interval);
          return [csv];
        }
      } catch (error) {
        if (!(error instanceof SmouError) || error.status !== 500) {
          throw error;
        }
        if (interval.end - interval.start < 24 * 60 * 60 * 1000) {
          const csv = fallbackCsv(tickets);
          unknownCosts += tickets.size;
          finish(interval);
          return [csv];
        }
      }
    }

    if (interval.end - interval.start < 60_000) {
      throw new Error("Smou ha retornat dades incompletes o inconsistents en un interval inferior a un minut.");
    }
    const leftResults = await collect(left, leftTickets);
    const rightResults = await collect(right, rightTickets);
    return [...leftResults, ...rightResults];
  }

  async function runJobs<T, U>(items: T[], operation: (item: T) => Promise<U>): Promise<U[]> {
    const results: U[] = new Array(items.length);
    let nextItem = 0;
    async function worker() {
      while (nextItem < items.length && !controller.signal.aborted) {
        const index = nextItem++;
        results[index] = await operation(items[index]);
      }
    }
    const workers = Array.from({ length: Math.min(MAX_CONCURRENT_REQUESTS, items.length) }, () => worker());
    try {
      await Promise.all(workers);
    } catch (error) {
      controller.abort();
      await Promise.allSettled(workers);
      throw error;
    }
    return results;
  }

  const years: Interval[] = [];
  let start = from.getTime();
  const end = to.getTime();
  while (start <= end) {
    const next = new Date(new Date(start).getFullYear() + 1, 0, 1).getTime();
    const intervalEnd = Math.min(end, next - 1);
    years.push({ start, end: intervalEnd });
    start = intervalEnd + 1;
  }

  const yearsWithTrips = await runJobs(years, async year => {
    if ((await getTickets(year)).size > 0) return true;
    const middle = Math.floor((year.start + year.end) / 2);
    const [left, right] = await Promise.all([
      getTickets({ start: year.start, end: middle }),
      getTickets({ start: middle + 1, end: year.end }),
    ]);
    if (left.size > 0 || right.size > 0) return true;
    finish(year);
    return false;
  });

  const intervals: Interval[] = [];
  years.forEach((year, index) => {
    if (!yearsWithTrips[index]) return;
    let current = year.start;
    while (current <= year.end) {
      const date = new Date(current);
      const next = new Date(date.getFullYear(), date.getMonth() + 2, 1).getTime();
      const intervalEnd = Math.min(year.end, next - 1);
      intervals.push({ start: current, end: intervalEnd });
      current = intervalEnd + 1;
    }
  });
  const results = await runJobs(intervals, interval => collect(interval));
  const contents = results.flat();
  const parsedTrips = contents.flatMap(csv => parseCSV(csv));
  const ids = [...new Set(parsedTrips.map(trip => trip.id).filter(id => /^\d+$/.test(id)))];
  const details: Record<string, TripStations> = {};
  let missingDetails = parsedTrips.filter(trip => !/^\d+$/.test(trip.id)).length;
  let completed = 0;
  const text = (value: unknown) => {
    if (typeof value !== 'string' && typeof value !== 'number') return null;
    return String(value).trim() || null;
  };
  const fetchDetail = async (id: string, withService: boolean): Promise<Response> => {
    const url = `${API}/tickets/${encodeURIComponent(id)}${withService ? '?serviceId=4' : ''}`;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const response = await limited(() => fetch(url, {
          headers: { ...headers, Accept: 'application/json' }, signal: controller.signal, credentials: 'omit', cache: 'no-store',
        }));
        if ((response.status !== 429 && response.status < 500) || attempt === 2) return response;
        const seconds = Number(response.headers.get('Retry-After'));
        const delay = response.status === 429 && seconds > 0 ? Math.min(seconds * 1000, 10000) : 200 * 2 ** attempt;
        await new Promise(resolve => setTimeout(resolve, delay));
      } catch (error) {
        if (controller.signal.aborted || attempt === 2) throw error;
        await new Promise(resolve => setTimeout(resolve, 200 * 2 ** attempt));
      }
    }
    throw new Error("No s'ha pogut obtenir el detall del trajecte.");
  };
  await runJobs(ids, async id => {
    let response: Response;
    try {
      response = await fetchDetail(id, true);
      if (response.status === 400 || response.status === 404) {
        response = await fetchDetail(id, false);
      }
      if (response.status === 401 || response.status === 403) {
        throw new SmouError("Smou ha rebutjat l'accés o la sessió ha caducat. Revisa les credencials i torna-ho a provar.", response.status);
      }
      if (!response.ok) {
        missingDetails++;
      } else {
        const body: unknown = await response.json();
        if (!body || typeof body !== 'object' ||
            ('ticketId' in body && String(body.ticketId) !== id) || !('bicingDetails' in body) ||
            !body.bicingDetails || typeof body.bicingDetails !== 'object') {
          missingDetails++;
        } else {
          const bd = body.bicingDetails;
          const get = (key: string) => key in bd ? text(Reflect.get(bd, key)) : null;
          const stations: TripStations = {
            startId: get('startStationId'), endId: get('endStationId'),
            startName: get('startStationName'), endName: get('endStationName'),
            bikeModel: get('bikeModel'), propulsionType: get('propulsionType'),
          };
          if (!stations.startId || !stations.endId) missingDetails++;
          details[id] = stations;
        }
      }
    } catch (error) {
      if (controller.signal.aborted || (error instanceof SmouError && (error.status === 401 || error.status === 403))) throw error;
      console.warn("No s'ha pogut obtenir un detall de trajecte", error);
      missingDetails++;
    }
    completed++;
    onProgress(90 + Math.floor(completed / ids.length * 10));
  });
  if (!ids.length) onProgress(100);
  return { contents, unknownCosts, details, missingDetails };
}
