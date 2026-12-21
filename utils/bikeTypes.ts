import bicingIds from '../data/bicing_ids';
import type { BicingTrip } from '../types';

export type BikeType = 'Elèctrica' | 'Mecànica';
type Evidence = 'smou-electric' | 'smou-mechanical' | 'known' | 'electric-cost' | 'mechanical-cost' | 'ambiguous';
export type BikeTypes = Record<string, { type: BikeType; evidence: Evidence }>;

const mechanicalIds = new Set(bicingIds.mecaniques.map(id => String(Number(id))));
const electricIds = new Set(bicingIds.electriques.map(id => String(Number(id))));

export const normalizeBikeId = (id: string): string | null => {
  const digits = id.replace(/\D/g, '');
  const number = Number(digits);
  return digits && Number.isSafeInteger(number) && number > 0 ? String(number) : null;
};

const classifyCost = (trip: BicingTrip): Evidence => {
  if (trip.cost === null || !Number.isFinite(trip.cost) || trip.durationMinutes < 0) return 'ambiguous';
  if (trip.cost > 0 && trip.durationMinutes <= 30) return 'electric-cost';
  if (trip.durationMinutes === 0) return 'ambiguous';
  const midBlocks = Math.ceil(Math.max(0, Math.min(trip.durationMinutes, 120) - 30) / 30);
  const maxBlocks = Math.ceil(Math.max(0, trip.durationMinutes - 120) / 60);
  const cents = Math.round(trip.cost * 100);
  const electric = 35 + 90 * midBlocks + 500 * maxBlocks;
  const mechanical = 70 * midBlocks + 500 * maxBlocks;
  if (cents === electric) return 'electric-cost';
  if (cents === mechanical) return 'mechanical-cost';
  return 'ambiguous';
};

const classifyDetail = (trip: BicingTrip): BikeTypes[string] | null => {
  const model = trip.stations?.bikeModel?.trim().toUpperCase();
  const propulsion = trip.stations?.propulsionType?.trim().toUpperCase();
  if (model === 'BOOST' || propulsion?.includes('ELECTRIC')) {
    return { type: 'Elèctrica', evidence: 'smou-electric' };
  }
  if (model === 'ICONIC' || model === 'FIT' || propulsion === 'HUMAN' || propulsion === 'MECHANICAL') {
    return { type: 'Mecànica', evidence: 'smou-mechanical' };
  }
  return null;
};

const rank: Record<Evidence, number> = {
  ambiguous: 0,
  'mechanical-cost': 1,
  'electric-cost': 2,
  known: 3,
  'smou-mechanical': 4,
  'smou-electric': 5,
};

export const classifyBikes = (trips: BicingTrip[], saved: BikeTypes = {}): BikeTypes => {
  const result: BikeTypes = { ...saved };
  for (const trip of trips) {
    const id = normalizeBikeId(trip.bikeId);
    if (!id) continue;

    let entry: BikeTypes[string];
    const detail = classifyDetail(trip);
    if (detail) entry = detail;
    else if (electricIds.has(id)) entry = { type: 'Elèctrica', evidence: 'known' };
    else if (mechanicalIds.has(id)) entry = { type: 'Mecànica', evidence: 'known' };
    else {
      const evidence = classifyCost(trip);
      entry = { type: evidence === 'mechanical-cost' ? 'Mecànica' : 'Elèctrica', evidence };
    }

    if (!result[id] || rank[entry.evidence] > rank[result[id].evidence] ||
        (entry.evidence === 'known' && result[id].evidence === 'known')) {
      result[id] = entry;
    }
  }
  return result;
};

export const getBikeType = (bikeId: string, types: BikeTypes): BikeType => {
  const id = normalizeBikeId(bikeId);
  return (id && types[id]?.type) || 'Elèctrica';
};

export const readBikeTypes = (storage: Pick<Storage, 'getItem'>): BikeTypes => {
  const raw = storage.getItem('bicing-bike-types-v1');
  if (!raw) return {};
  const parsed: unknown = JSON.parse(raw);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('Dades de tipus de bici invàlides');
  const result: BikeTypes = {};
  for (const [id, value] of Object.entries(parsed)) {
    if (!value || typeof value !== 'object' || !('type' in value) || !('evidence' in value)) throw new Error('Dades de tipus de bici invàlides');
    const { type, evidence } = value;
    if (normalizeBikeId(id) !== id || (type !== 'Elèctrica' && type !== 'Mecànica') ||
        (evidence !== 'smou-electric' && evidence !== 'smou-mechanical' && evidence !== 'known' &&
         evidence !== 'electric-cost' && evidence !== 'mechanical-cost' && evidence !== 'ambiguous')) {
      throw new Error('Dades de tipus de bici invàlides');
    }
    result[id] = { type, evidence };
  }
  return result;
};

export const writeBikeTypes = (storage: Pick<Storage, 'setItem'>, types: BikeTypes) => {
  storage.setItem('bicing-bike-types-v1', JSON.stringify(types));
};
