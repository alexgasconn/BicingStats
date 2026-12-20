import { loadStationCache, saveStationCache } from './localHistory';

export interface Station {
  id: string;
  name: string;
  lat: number;
  lon: number;
  altitude: number | null;
  district: string | null;
  neighbourhood: string | null;
}

const STATIONS_URL = 'https://barcelona-sp.publicbikesystem.net/customer/gbfs/v2/en/station_information';

export function parseStationFeed(value: unknown): Station[] {
  if (!value || typeof value !== 'object' || !('data' in value) ||
      !value.data || typeof value.data !== 'object' || !('stations' in value.data) ||
      !Array.isArray(value.data.stations)) throw new Error("El catàleg d'estacions té un format inesperat.");
  const stations: Station[] = [];
  for (const entry of value.data.stations) {
    if (!entry || typeof entry !== 'object' || typeof entry.station_id !== 'string' ||
        typeof entry.lat !== 'number' || !Number.isFinite(entry.lat) ||
        typeof entry.lon !== 'number' || !Number.isFinite(entry.lon) ||
        Math.abs(entry.lat) > 90 || Math.abs(entry.lon) > 180) continue;
    const parts = typeof entry.cross_street === 'string' ? entry.cross_street.split('/') : [];
    const area = (part?: string) => part ? part.replace(/^\d+-/, '') : null;
    stations.push({
      id: entry.station_id,
      name: typeof entry.name === 'string' ? entry.name : `Estació ${entry.station_id}`,
      lat: entry.lat, lon: entry.lon,
      altitude: typeof entry.altitude === 'number' && Number.isFinite(entry.altitude) ? entry.altitude : null,
      district: area(parts[0]), neighbourhood: area(parts[1]),
    });
  }
  if (!stations.length) throw new Error("El catàleg no conté estacions vàlides.");
  return stations;
}

export async function getStations(): Promise<{ stations: Station[]; warning: string | null }> {
  let cached: Station[] = [];
  let cacheWarning: string | null = null;
  try {
    cached = await loadStationCache();
  } catch (error) {
    console.error("No s'ha pogut llegir el catàleg local", error);
    cacheWarning = "No s'ha pogut llegir el catàleg local d'estacions.";
  }
  try {
    const response = await fetch(STATIONS_URL, { credentials: 'omit' });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const live = parseStationFeed(await response.json());
    const merged = new Map(cached.map(station => [station.id, station]));
    live.forEach(station => merged.set(station.id, station));
    const stations = [...merged.values()];
    try {
      await saveStationCache(stations);
    } catch (error) {
      console.error("No s'ha pogut desar el catàleg local", error);
      cacheWarning = "No s'ha pogut desar el catàleg d'estacions per utilitzar-lo sense connexió.";
    }
    return { stations, warning: cacheWarning };
  } catch (error) {
    if (!cached.length) throw error;
    console.warn("No s'ha pogut actualitzar el catàleg d'estacions", error);
    return { stations: cached, warning: "No s'ha pogut actualitzar el catàleg; s'utilitzen les estacions desades." };
  }
}
