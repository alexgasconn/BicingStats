import React, { useEffect, useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { BicingTrip } from '../../types';
import { calculateGeography } from '../../utils/geography';
import { getStations } from '../../utils/stations';
import type { Station } from '../../utils/stations';
import { StationMap } from '../StationMap';
import type { DetailSelection } from '../../utils/tripAnalysis';

type MapMode = 'heat' | 'starts' | 'ends';

export const GeographyView: React.FC<{ trips: BicingTrip[]; onSelect: (selection: DetailSelection) => void }> = ({ trips, onSelect }) => {
  const [stations, setStations] = useState<Station[]>([]);
  const [warning, setWarning] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);
  const [mode, setMode] = useState<MapMode>('heat');

  useEffect(() => {
    let active = true;
    setLoading(true);
    getStations().then(result => {
      if (active) {
        setStations(result.stations);
        setWarning(result.warning);
      }
    }).catch(error => {
      console.error("No s'han pogut carregar les estacions", error);
      if (active) setWarning("No s'ha pogut carregar el catàleg públic d'estacions; es mostren els noms disponibles als trajectes.");
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [attempt]);

  const geo = useMemo(() => calculateGeography(trips, stations), [trips, stations]);
  const [search, setSearch] = useState('');
  const matchingStations = geo.usage.filter(item => `${item.id} ${item.name}`.toLocaleLowerCase().includes(search.toLocaleLowerCase().trim()));
  const matchingRoutes = geo.routes.filter(route => `${route.start} ${route.end}`.toLocaleLowerCase().includes(search.toLocaleLowerCase().trim()));
  const selectStation = (id: string) => {
    const item = geo.usage.find(station => station.id === id);
    if (item) onSelect({ kind: 'station', id, title: `Estació #${id} · ${item.name}` });
  };

  const topStations = geo.usage.slice(0, 8).map(item => ({ name: `#${item.id}`, sortides: item.starts, arribades: item.ends }));
  const cards = [
    { label: 'Trajectes amb estacions', value: `${geo.withDetails} / ${trips.length}`, detail: 'origen i destinació coneguts' },
    { label: 'Estacions diferents', value: String(geo.usage.length), detail: 'utilitzades al període' },
    { label: 'Distància en línia recta', value: geo.withCoordinates ? `${geo.distance.toFixed(1)} km` : 'N/D', detail: `${geo.withCoordinates} trajectes amb coordenades` },
    { label: 'Desnivell net', value: geo.withHeights ? `↑ ${Math.round(geo.ascent)} m · ↓ ${Math.round(geo.descent)} m` : 'N/D', detail: `${geo.withHeights} trajectes amb altitud` },
  ];

  return (
    <div className="space-y-6 animate-in fade-in">
      <div>
        <h2 className="text-2xl font-black text-gray-900">El teu mapa de Bicing</h2>
        <p className="mt-1 text-sm text-gray-500">Estacions, barris i trajectes del període seleccionat.</p>
      </div>
      {!geo.usage.length && !loading && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          No hi ha estacions en aquests trajectes. Importa l'historial directament des de Smou: els fitxers normals no inclouen l'origen ni la destinació.
        </div>
      )}
      {warning && <div role="alert" className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
        {warning} <button className="font-bold underline" onClick={() => setAttempt(value => value + 1)}>Torna-ho a provar</button>
      </div>}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map(card => <div key={card.label} className="rounded-2xl border border-gray-200 bg-white p-4">
          <div className="text-xs font-bold uppercase text-gray-500">{card.label}</div>
          <div className="mt-2 text-2xl font-black text-gray-900">{card.value}</div>
          <div className="mt-1 text-xs text-gray-500">{card.detail}</div>
        </div>)}
      </div>
      <div className="rounded-2xl border border-gray-200 bg-white p-4 md:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div><h3 className="text-lg font-bold">Mapa d'estacions</h3>
            <p className="text-xs text-gray-500">Mapa de CARTO/OpenStreetMap. El proveïdor rep la teva IP i les zones consultades, no els trajectes.</p>
          </div>
          <div className="flex gap-1 rounded-lg bg-gray-100 p-1" aria-label="Mode del mapa">
            {([['heat', 'Calor'], ['starts', 'Sortides'], ['ends', 'Arribades']] as const).map(([value, label]) =>
              <button key={value} onClick={() => setMode(value)} aria-pressed={mode === value}
                className={`rounded-md px-3 py-1 text-xs font-bold ${mode === value ? 'bg-white text-red-700 shadow' : 'text-gray-600'}`}>{label}</button>)}
          </div>
        </div>
        {loading ? <p className="py-16 text-center text-sm text-gray-500">Carregant estacions…</p> :
          <StationMap stations={stations} usage={geo.usage} mode={mode} onSelect={selectStation} />}
        <p className="mt-3 text-sm text-gray-600">Selecciona un punt o una estació de la llista per veure'n l'anàlisi.</p>
      </div>
      <label className="block rounded-xl border border-gray-200 bg-white p-4 text-sm font-bold">
        Cerca estacions i rutes
        <input value={search} onChange={event => setSearch(event.target.value)} placeholder="Nom o número d'estació" className="mt-2 block w-full rounded-lg border border-gray-300 p-2 font-normal" />
      </label>
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-2xl border border-gray-200 bg-white p-5">
          <h3 className="font-bold">Estacions més utilitzades</h3>
          {topStations.length ? <div className="mt-4 h-72"><ResponsiveContainer width="100%" height="100%">
            <BarChart data={topStations} margin={{ top: 10, right: 10, left: -20, bottom: 10 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} /><XAxis dataKey="name" fontSize={10} /><YAxis allowDecimals={false} fontSize={10} />
              <Tooltip /><Bar dataKey="sortides" name="Sortides" fill="#dc2626" /><Bar dataKey="arribades" name="Arribades" fill="#2563eb" />
            </BarChart>
          </ResponsiveContainer></div> : <p className="mt-4 text-sm text-gray-500">Sense dades disponibles.</p>}
          <ul className="mt-3 max-h-60 space-y-1 overflow-y-auto text-sm text-gray-600">{matchingStations.map(item =>
            <li key={item.id}><button className="text-left hover:underline" onClick={() => selectStation(item.id)}>#{item.id} {item.name}: {item.starts} sortides, {item.ends} arribades</button></li>)}</ul>
        </div>
        <div className="rounded-2xl border border-gray-200 bg-white p-5">
          <h3 className="font-bold">Rutes més repetides</h3>
          {matchingRoutes.length ? <ol className="mt-4 max-h-96 space-y-3 overflow-y-auto">{matchingRoutes.map(route =>
            <li key={JSON.stringify([route.startId, route.endId])} className="border-b border-gray-100 pb-2 text-sm">
              <button onClick={() => onSelect({ kind: 'route', startId: route.startId, endId: route.endId, title: `${route.start} → ${route.end}` })}
                className="flex w-full justify-between gap-3 text-left hover:text-bicing hover:underline"><span>{route.start} → {route.end}</span><strong className="whitespace-nowrap">{route.count} viatges</strong></button>
            </li>)}</ol> : <p className="mt-4 text-sm text-gray-500">Sense dades disponibles.</p>}
        </div>
      </div>
      <div className="rounded-2xl border border-gray-200 bg-white p-5">
        <h3 className="font-bold">Barris més visitats</h3>
        <p className="mt-1 text-xs text-gray-500">Cada sortida i arribada compta com una visita al barri de l'estació.</p>
        {geo.neighbourhoods.length ? <div className="mt-4 flex flex-wrap gap-2">{geo.neighbourhoods.slice(0, 15).map(area =>
          <span key={area.name} className="rounded-full bg-red-50 px-3 py-2 text-sm text-red-900">{area.name} <strong>{area.count}</strong></span>)}</div> :
          <p className="mt-4 text-sm text-gray-500">Sense dades disponibles.</p>}
      </div>
      <p className="text-xs leading-relaxed text-gray-500">
        Distància calculada en línia recta entre estacions, no per la ruta real. El desnivell és la diferència d'altitud entre origen i destinació, no la pujada acumulada pel carrer.
        Coordenades, barris i altituds: catàleg públic GBFS de Bicing; algunes estacions antigues poden faltar o haver canviat.
      </p>
    </div>
  );
};
