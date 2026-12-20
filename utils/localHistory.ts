import type { BicingTrip } from '../types';
import type { Station } from './stations';

const DATABASE = 'bicing-wrapped';
const STORE = 'data';

async function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new Error("No s'ha pogut obrir l'emmagatzematge local: tanca altres pestanyes de l'aplicació."));
  });
}

async function transact<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDatabase();
  try {
    return await new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE, mode);
      const request = action(transaction.objectStore(STORE));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onerror = () => reject(transaction.error);
      transaction.onabort = () => reject(transaction.error || new Error("Operació local cancel·lada."));
    });
  } finally {
    db.close();
  }
}

export async function saveHistory(trips: BicingTrip[]): Promise<void> {
  await transact('readwrite', store => store.put(trips, 'history'));
}

export async function loadHistory(): Promise<BicingTrip[] | null> {
  const value: unknown = await transact('readonly', store => store.get('history'));
  if (value === undefined) return null;
  if (!Array.isArray(value) || value.some(trip => !trip || typeof trip !== 'object' ||
      !(trip.startDate instanceof Date) || !Number.isFinite(trip.startDate.getTime()) ||
      !(trip.endDate instanceof Date) || !Number.isFinite(trip.endDate.getTime()) ||
      typeof trip.id !== 'string' || typeof trip.bikeId !== 'string')) {
    throw new Error("L'historial local té un format invàlid.");
  }
  return value;
}

export async function deleteHistory(): Promise<void> {
  await transact('readwrite', store => store.delete('history'));
}

export async function saveStationCache(stations: Station[]): Promise<void> {
  await transact('readwrite', store => store.put(stations, 'stations'));
}

export async function loadStationCache(): Promise<Station[]> {
  const value: unknown = await transact('readonly', store => store.get('stations'));
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.some(station => !station || typeof station !== 'object' ||
      typeof station.id !== 'string' || typeof station.lat !== 'number' || !Number.isFinite(station.lat) ||
      typeof station.lon !== 'number' || !Number.isFinite(station.lon))) {
    throw new Error("El catàleg local d'estacions té un format invàlid.");
  }
  return value;
}
