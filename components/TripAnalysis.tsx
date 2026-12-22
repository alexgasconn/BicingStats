import React, { useEffect, useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { BicingTrip } from '../types';
import { getBikeType, normalizeBikeId } from '../utils/bikeTypes';
import type { BikeTypes } from '../utils/bikeTypes';
import { analyzeTrips, calculateStationBikeMatrix } from '../utils/tripAnalysis';
import { calculateGeography } from '../utils/geography';
import { getStations } from '../utils/stations';
import type { Station } from '../utils/stations';

interface TripAnalysisProps {
  title: string;
  trips: BicingTrip[];
  bikeTypes: BikeTypes;
  stationId?: string;
  onClose: () => void;
}

export const TripAnalysis: React.FC<TripAnalysisProps> = ({ title, trips, bikeTypes, stationId, onClose }) => {
  const analysis = useMemo(() => analyzeTrips(trips, bikeTypes, stationId), [trips, bikeTypes, stationId]);
  const stationBikeMatrix = useMemo(
    () => stationId ? calculateStationBikeMatrix(trips, bikeTypes, stationId) : null,
    [trips, bikeTypes, stationId],
  );
  const sorted = useMemo(() => [...trips].sort((a, b) => b.startDate.getTime() - a.startDate.getTime()), [trips]);
  const [stations, setStations] = useState<Station[]>([]);
  const [stationWarning, setStationWarning] = useState<string | null>(null);
  const hasStations = trips.some(trip => trip.stations?.startId || trip.stations?.endId);
  useEffect(() => {
    if (!hasStations) return;
    let active = true;
    getStations().then(result => {
      if (active) {
        setStations(result.stations);
        setStationWarning(result.warning);
      }
    }).catch(error => {
      console.error("No s'han pogut carregar les estacions per a l'anàlisi", error);
      if (active) setStationWarning("No s'han pogut obtenir les coordenades ni les altituds de les estacions.");
    });
    return () => { active = false; };
  }, [hasStations]);
  const geo = useMemo(() => calculateGeography(trips, stations), [trips, stations]);
  const percentage = (n: number) => trips.length ? (n / trips.length * 100).toFixed(1) : '0.0';
  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 p-3" role="dialog" aria-modal="true" aria-labelledby="analysis-title">
      <div className="max-h-[95vh] w-full max-w-5xl overflow-y-auto rounded-2xl bg-white p-5 shadow-xl md:p-8">
        <div className="flex items-start justify-between gap-4">
          <div><h2 id="analysis-title" className="text-xl font-black text-gray-900">{title}</h2>
            <p className="mt-1 text-xs text-gray-500">Trajectes del període seleccionat. Tipus de bici estimat; imports originals, sense quotes.</p></div>
          <button onClick={onClose} aria-label="Tancar anàlisi" className="rounded-lg bg-gray-100 px-3 py-2 font-bold">✕</button>
        </div>
        <div className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-4">
          {[
            ['Trajectes', String(trips.length)],
            ['Durada total', `${analysis.totalMinutes} min`],
            ['Durada mitjana', trips.length ? `${(analysis.totalMinutes / trips.length).toFixed(1)} min` : 'N/D'],
            ['Cost original conegut', analysis.knownCosts ? `${analysis.knownCost.toFixed(2)} €` : 'N/D'],
            ['Elèctriques', `${analysis.electric} (${percentage(analysis.electric)}%)`],
            ['Mecàniques', `${analysis.mechanical} (${percentage(analysis.mechanical)}%)`],
            ['Bicis diferents', String(analysis.bikes.length)],
            ['Hores punta d’inici', analysis.peakHours.join(', ') || 'N/D'],
            ['Estacions diferents', String(geo.usage.length)],
            ['Rutes diferents', String(geo.routes.length)],
            ['Distància en línia recta', geo.withCoordinates ? `${geo.distance.toFixed(1)} km` : 'N/D'],
            ['Desnivell net', geo.withHeights ? `↑ ${Math.round(geo.ascent)} m · ↓ ${Math.round(geo.descent)} m` : 'N/D'],
          ].map(([label, value]) => <div key={label} className="rounded-xl bg-gray-50 p-3">
            <div className="text-xs font-bold uppercase text-gray-500">{label}</div><div className="mt-1 text-lg font-black">{value}</div>
          </div>)}
        </div>
        {stationBikeMatrix && <section className="mt-5">
          <h3 className="font-bold">Moviments per tipus de bici</h3>
          <div className="mt-2 overflow-hidden rounded-xl border border-gray-200">
            <table className="w-full text-left text-sm">
              <thead className="bg-gray-50 text-xs text-gray-500">
                <tr><th className="p-3">Moviment</th><th className="p-3">Mecànica</th><th className="p-3">Elèctrica</th></tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                <tr><th scope="row" className="p-3 font-semibold">Sortides</th><td className="p-3">{stationBikeMatrix.starts.mechanical}</td><td className="p-3">{stationBikeMatrix.starts.electric}</td></tr>
                <tr><th scope="row" className="p-3 font-semibold">Arribades</th><td className="p-3">{stationBikeMatrix.ends.mechanical}</td><td className="p-3">{stationBikeMatrix.ends.electric}</td></tr>
              </tbody>
            </table>
          </div>
          {(stationBikeMatrix.starts.unknown || stationBikeMatrix.ends.unknown) > 0 && <p className="mt-1 text-xs text-gray-500">
            Tipus desconegut: {stationBikeMatrix.starts.unknown} sortides · {stationBikeMatrix.ends.unknown} arribades.
          </p>}
        </section>}
        <p className="mt-2 text-xs text-gray-500">Cost conegut en {analysis.knownCosts} de {trips.length} trajectes.
          {analysis.unknown > 0 && ` Tipus desconegut en ${analysis.unknown} trajectes sense ID vàlid.`}
          {stationId && ` ${analysis.starts} sortides i ${analysis.ends} arribades; un mateix trajecte pot comptar en ambdues.`}
        </p>
        <p className="mt-1 text-xs text-gray-500">Distància en línia recta: {geo.withCoordinates} trajectes amb coordenades. Desnivell net: {geo.withHeights} trajectes amb altituds; no és la pujada real acumulada.</p>
        {stationId && <p className="mt-1 text-xs text-gray-500">Hora punta de sortides: {analysis.peakStarts.join(', ') || 'N/D'} · Hora punta d'arribades: {analysis.peakEnds.join(', ') || 'N/D'}.</p>}
        {stationWarning && <p role="alert" className="mt-2 text-xs text-amber-800">{stationWarning}</p>}
        <div className="mt-6">
          <h3 className="font-bold">Histograma d'hores</h3>
          <p className="text-xs text-gray-500">Hora d'inici del trajecte{stationId ? "; per a les arribades s'utilitza l'hora de finalització" : ''}.</p>
          <div className="mt-3 h-60 w-full"><ResponsiveContainer width="100%" height="100%">
            <BarChart data={analysis.hours} margin={{ left: -20, right: 10 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} /><XAxis dataKey="hour" tick={{ fontSize: 10 }} interval={2} /><YAxis allowDecimals={false} tick={{ fontSize: 10 }} /><Tooltip />
              {stationId ? <><Bar dataKey="starts" name="Sortides" fill="#dc2626" /><Bar dataKey="ends" name="Arribades" fill="#2563eb" /></> :
                <><Bar dataKey="mechanical" stackId="type" name="Mecàniques" fill="#dc2626" /><Bar dataKey="electric" stackId="type" name="Elèctriques" fill="#eab308" /><Bar dataKey="unknown" stackId="type" name="Desconegudes" fill="#9ca3af" /></>}
            </BarChart>
          </ResponsiveContainer></div>
        </div>
        <div className="mt-6 grid gap-5 md:grid-cols-2">
          <section><h3 className="font-bold">Bicicletes utilitzades</h3>
            {analysis.bikes.length ? <ul className="mt-2 max-h-40 space-y-1 overflow-y-auto text-sm">{analysis.bikes.map(bike =>
              <li key={bike.id}>#{bike.id} · {getBikeType(bike.id, bikeTypes)} · {bike.count} trajectes</li>)}</ul> : <p className="mt-2 text-sm text-gray-500">Sense IDs vàlids.</p>}
          </section>
          <section><h3 className="font-bold">Rutes utilitzades</h3>
            {analysis.routes.length ? <ul className="mt-2 max-h-40 space-y-1 overflow-y-auto text-sm">{analysis.routes.map((route, index) =>
              <li key={index}>{route.start} → {route.end} · {route.count}</li>)}</ul> : <p className="mt-2 text-sm text-gray-500">Sense estacions disponibles.</p>}
          </section>
          <section><h3 className="font-bold">Estacions utilitzades</h3>
            {geo.usage.length ? <ul className="mt-2 max-h-40 space-y-1 overflow-y-auto text-sm">{geo.usage.map(item =>
              <li key={item.id}>#{item.id} {item.name} · {item.starts} sortides · {item.ends} arribades</li>)}</ul> : <p className="mt-2 text-sm text-gray-500">Sense estacions disponibles.</p>}
          </section>
        </div>
        <section className="mt-6"><h3 className="font-bold">Tots els trajectes ({trips.length})</h3>
          <div className="mt-2 max-h-80 overflow-auto rounded-xl border border-gray-200">
            <table className="w-full text-left text-xs"><thead className="sticky top-0 bg-gray-50 text-gray-600"><tr>
              <th className="p-3">Data i hora</th><th className="p-3">Bici / tipus</th><th className="p-3">Origen → destinació</th><th className="p-3">Durada</th><th className="p-3">Cost original</th>
            </tr></thead><tbody className="divide-y divide-gray-100">
              {sorted.map((trip, index) => <tr key={`${trip.id}-${index}`}><td className="p-3 whitespace-nowrap">{trip.startDate.toLocaleString('ca-ES')}</td>
                <td className="p-3 whitespace-nowrap">{normalizeBikeId(trip.bikeId) ? `#${trip.bikeId} · ${getBikeType(trip.bikeId, bikeTypes)}` : 'N/D'}</td>
                <td className="p-3">{trip.stations?.startName || (trip.stations?.startId ? `#${trip.stations.startId}` : 'N/D')} → {trip.stations?.endName || (trip.stations?.endId ? `#${trip.stations.endId}` : 'N/D')}</td>
                <td className="p-3">{trip.durationMinutes} min</td><td className="p-3 whitespace-nowrap">{trip.cost === null ? 'N/D' : `${trip.cost.toFixed(2)} €`}</td></tr>)}
            </tbody></table>
          </div>
        </section>
      </div>
    </div>
  );
};
