import React, { useMemo, useState } from 'react';
import {
  Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import type { BicingTrip } from '../../types';
import { useStations } from '../../hooks/useStations';
import { calculateStationStats } from '../../utils/stationStats';
import { StatCard } from '../StatCard';
import type { DetailSelection } from '../../utils/tripAnalysis';

interface StationsViewProps {
  trips: BicingTrip[];
  startDate: string;
  endDate: string;
  onSelect: (selection: DetailSelection) => void;
}

export const StationsView: React.FC<StationsViewProps> = ({ trips, startDate, endDate, onSelect }) => {
  const { stations, warning, loading, retry } = useStations();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const stats = useMemo(() => calculateStationStats(trips, stations, startDate, endDate), [trips, stations, startDate, endDate]);
  const catalog = useMemo(() => {
    const used = new Map<string, ReturnType<typeof calculateStationStats>['rows'][number]>(stats.rows.map(row => [row.id, row]));
    const items = stations.map(station => ({
      id: station.id, name: used.get(station.id)?.name || station.name,
      station, activity: used.get(station.id),
    }));
    for (const row of stats.rows) {
      if (!row.station) items.push({ id: row.id, name: row.name, station: row.station, activity: row });
    }
    return items.sort((a, b) => (b.activity?.movements || 0) - (a.activity?.movements || 0) || a.id.localeCompare(b.id, undefined, { numeric: true }));
  }, [stations, stats.rows]);
  const query = search.toLocaleLowerCase().trim();
  const matching = catalog.filter(item =>
    (status === 'all' || (status === 'used' ? !!item.activity : !item.activity)) &&
    `${item.id} ${item.name} ${item.station?.neighbourhood || ''} ${item.station?.district || ''}`.toLocaleLowerCase().includes(query));
  const selectStation = (id: string, name: string) => onSelect({ kind: 'station', id, title: `Estació #${id} · ${name}` });
  const maxMovements = stats.rows[0]?.movements || 1;
  const ranking = stats.rows.slice(0, 10).map(row => ({ ...row, label: `#${row.id}` }));
  const formatDate = (date: Date) => date.toLocaleDateString('ca-ES');

  return <div className="space-y-6 animate-in fade-in">
    <div>
      <h2 className="text-2xl font-black text-gray-900">Les teves estacions</h2>
      <p className="mt-1 text-sm text-gray-500">El teu àlbum d'estacions, hàbits i descobertes del període seleccionat.</p>
    </div>
    {warning && <p role="alert" className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">
      {warning} <button className="font-bold underline" onClick={retry}>Torna-ho a provar</button>
    </p>}
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <StatCard label="Estacions utilitzades" value={stats.rows.length} subValue="origen o destinació" />
      <StatCard label="Cobertura del catàleg" value={loading ? '...' : stats.coverage === null ? 'N/D' : `${stats.coverage.toFixed(1)}%`}
        subValue={loading ? 'Carregant catàleg' : `${stats.usedCatalog} de ${stats.catalogTotal} estacions del catàleg`} />
      <StatCard label="Moviments" value={stats.starts + stats.ends} subValue={`${stats.starts} sortides · ${stats.ends} arribades`} />
      <StatCard label="Estacions repetides" value={stats.repeated} subValue="en dos o més trajectes" />
    </div>
    <p className="text-sm text-gray-600">{stats.tripsWithStations} de {stats.totalTrips} trajectes tenen almenys una estació identificada.
      {' '}La cobertura només compara estacions presents al catàleg disponible, no tota la xarxa històrica.</p>
    {!stats.rows.length && <p className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
      No hi ha estacions identificades en aquest període. Amplia les dates o importa directament des de Smou; els fitxers originals no solen incloure les estacions.
    </p>}
    {stats.rows.length > 0 && <>
      <div className="grid gap-6 lg:grid-cols-2">
        <section className="min-w-0 rounded-2xl border border-gray-200 bg-white p-5">
          <h3 className="font-bold">Les 10 estacions més utilitzades</h3>
          <p className="mt-1 text-xs text-gray-500">Una sortida i una arribada compten com dos moviments, encara que siguin a la mateixa estació.</p>
          <div className="mt-4 h-80"><ResponsiveContainer width="100%" height="100%">
            <BarChart data={ranking} layout="vertical" margin={{ left: 0, right: 12 }}>
              <CartesianGrid strokeDasharray="3 3" horizontal={false} />
              <XAxis type="number" allowDecimals={false} fontSize={10} />
              <YAxis type="category" dataKey="label" width={55} fontSize={11} />
              <Tooltip /><Legend />
              <Bar dataKey="starts" name="Sortides" stackId="visits" fill="#dc2626" />
              <Bar dataKey="ends" name="Arribades" stackId="visits" fill="#2563eb" />
            </BarChart>
          </ResponsiveContainer></div>
          <div className="mt-3 flex flex-wrap gap-2">{ranking.map(row =>
            <button key={row.id} onClick={() => selectStation(row.id, row.name)} className="rounded-full bg-gray-100 px-3 py-1 text-xs font-bold hover:bg-red-50 hover:text-bicing">
              #{row.id} · {row.movements}
            </button>)}</div>
        </section>
        <section className="min-w-0 rounded-2xl border border-gray-200 bg-white p-5">
          <h3 className="font-bold">Descobrint estacions</h3>
          <p className="mt-1 text-xs text-gray-500">Estacions diferents acumulades des de l'inici del filtre. «Noves» vol dir primer ús dins d'aquest període, no de tot l'historial.</p>
          <div className="mt-4 h-80"><ResponsiveContainer width="100%" height="100%">
            <LineChart data={stats.evolution} margin={{ left: -20, right: 12 }}>
              <CartesianGrid strokeDasharray="3 3" /><XAxis dataKey="month" fontSize={10} minTickGap={30} />
              <YAxis allowDecimals={false} fontSize={10} /><Tooltip /><Legend />
              <Line type="stepAfter" dataKey="stations" name="Acumulades" stroke="#dc2626" strokeWidth={3} dot={false} />
              <Line dataKey="discovered" name="Noves al període" stroke="#2563eb" strokeWidth={2} dot={false} />
            </LineChart>
          </ResponsiveContainer></div>
        </section>
        <section className="min-w-0 rounded-2xl border border-gray-200 bg-white p-5">
          <h3 className="font-bold">Quan agafes i tornes la bici?</h3>
          <p className="mt-1 text-xs text-gray-500">Sortides per hora d'inici i arribades per hora de finalització, en hora local.</p>
          <div className="mt-4 h-64"><ResponsiveContainer width="100%" height="100%">
            <BarChart data={stats.hours} margin={{ left: -20, right: 12 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} /><XAxis dataKey="hour" fontSize={10} interval={2} />
              <YAxis allowDecimals={false} fontSize={10} /><Tooltip /><Legend />
              <Bar dataKey="starts" name="Sortides" fill="#dc2626" /><Bar dataKey="ends" name="Arribades" fill="#2563eb" />
            </BarChart>
          </ResponsiveContainer></div>
        </section>
        <section className="min-w-0 rounded-2xl border border-gray-200 bg-white p-5">
          <h3 className="font-bold">Els teus barris</h3>
          <p className="mt-1 text-xs text-gray-500">Moviments en estacions amb barri conegut. Màxim 8 barris.</p>
          {stats.neighbourhoods.length ? <div className="mt-4 h-64"><ResponsiveContainer width="100%" height="100%">
            <BarChart data={stats.neighbourhoods.slice(0, 8)} layout="vertical" margin={{ left: 0, right: 12 }}>
              <CartesianGrid strokeDasharray="3 3" horizontal={false} /><XAxis type="number" allowDecimals={false} fontSize={10} />
              <YAxis type="category" dataKey="name" width={110} fontSize={10} /><Tooltip />
              <Bar dataKey="count" name="Moviments" fill="#f97316" />
            </BarChart>
          </ResponsiveContainer></div> : <p className="py-12 text-center text-sm text-gray-500">No hi ha barris disponibles al catàleg per a aquestes estacions.</p>}
        </section>
      </div>
    </>}
    <section className="rounded-2xl border border-gray-200 bg-white p-5">
      <h3 className="font-bold">Cobertura i ús per barri</h3>
      <p className="mt-1 text-sm text-gray-600">
        {stats.neighbourhoodCoverage.filter(area => area.used > 0).length} de {stats.neighbourhoodCoverage.length} barris del catàleg explorats.
      </p>
      <p className="mt-1 text-xs text-gray-500">Cobertura: estacions utilitzades del barri / estacions del barri al catàleg.
        {' '}Pes d'ús: moviments del barri / tots els moviments identificats del període, inclosos els de barri desconegut.</p>
      {stats.unknownNeighbourhoodMovements > 0 && <p className="mt-2 text-xs text-amber-900">
        {stats.unknownNeighbourhoodMovements} {stats.unknownNeighbourhoodMovements === 1 ? "moviment sense barri conegut; no s'assigna" : "moviments sense barri conegut; no s'assignen"} a cap barri.
      </p>}
      {stats.neighbourhoodCoverage.length ? <div className="mt-4 max-h-96 overflow-auto">
        <table className="w-full min-w-[560px] text-left text-sm">
          <thead className="sticky top-0 bg-white text-xs text-gray-500">
            <tr><th className="p-2">Barri</th><th className="p-2">Estacions utilitzades</th><th className="p-2">Cobertura</th><th className="p-2 text-right">Moviments</th><th className="p-2 text-right">Pes d'ús</th></tr>
          </thead>
          <tbody className="divide-y divide-gray-100">{stats.neighbourhoodCoverage.map(area => <tr key={area.name}>
            <th scope="row" className="p-2 font-semibold">{area.name}</th>
            <td className="p-2">{area.used} / {area.total}</td>
            <td className="min-w-[140px] p-2">
              <span>{area.coverage.toFixed(1)}%</span>
              <div className="mt-1 h-2 rounded-full bg-gray-100" role="progressbar" aria-label={`Cobertura de ${area.name}`}
                aria-valuemin={0} aria-valuemax={100} aria-valuenow={area.coverage}>
                <div className="h-full rounded-full bg-bicing" style={{ width: `${area.coverage}%` }} />
              </div>
            </td>
            <td className="p-2 text-right">{area.movements}</td><td className="p-2 text-right">{area.movementShare.toFixed(1)}%</td>
          </tr>)}</tbody>
        </table>
      </div> : <p className="mt-4 text-sm text-gray-500">{loading ? 'Carregant barris...' : 'No hi ha barris disponibles al catàleg.'}</p>}
    </section>
    <section className="rounded-2xl border border-gray-200 bg-white p-5">
      <h3 className="font-bold">Àlbum d'estacions</h3>
      <p className="mt-1 text-xs text-gray-500">Més intensitat, més moviments. Les grises no s'han utilitzat al període seleccionat. Selecciona una estació utilitzada per veure trajectes, hores, bicis i costos originals.</p>
      <div className="mt-4 flex flex-col gap-3 sm:flex-row">
        <label className="flex-1 text-sm font-bold">Cerca estacions
          <input value={search} onChange={event => setSearch(event.target.value)} placeholder="Número, nom, barri o districte"
            className="mt-1 block w-full rounded-lg border border-gray-300 p-2 font-normal" />
        </label>
        <div className="text-sm font-bold">
          <label htmlFor="station-status">Mostrar estacions</label>
          <select id="station-status" value={status} onChange={event => setStatus(event.target.value)} className="mt-1 block w-full rounded-lg border border-gray-300 bg-white p-2 font-normal">
            <option value="all">Totes</option><option value="used">Utilitzades</option><option value="unused">Pendents</option>
          </select>
        </div>
      </div>
      <p className="mt-3 text-xs text-gray-500" aria-live="polite">{matching.length} {matching.length === 1 ? 'estació mostrada' : 'estacions mostrades'} · ordre per moviments</p>
      {loading && <p className="mt-3 text-sm text-gray-500">Carregant catàleg d'estacions...</p>}
      {!matching.length && !loading && <p className="mt-4 text-sm text-gray-500">Cap estació coincideix amb els filtres.</p>}
      <div className="mt-4 grid max-h-[560px] grid-cols-2 gap-3 overflow-y-auto sm:grid-cols-3 lg:grid-cols-4">
        {matching.map(item => {
          const activity = item.activity;
          const color = !activity ? 'bg-gray-50 text-gray-400 border-gray-200' :
            activity.movements / maxMovements >= 0.5 ? 'bg-red-600 text-white border-red-700' :
            activity.movements / maxMovements >= 0.15 ? 'bg-red-100 text-red-900 border-red-200' : 'bg-red-50 text-red-900 border-red-100';
          return <button key={item.id} disabled={!activity} onClick={() => selectStation(item.id, item.name)}
            title={activity ? `Primer trajecte: ${formatDate(activity.firstUsed)}. Darrer: ${formatDate(activity.lastUsed)}. Connexions amb ${activity.connections} estacions diferents.` : 'Sense trajectes al període'}
            className={`min-w-0 rounded-xl border p-3 text-left ${activity ? 'transition-shadow hover:shadow-md focus-visible:ring-2 focus-visible:ring-red-500' : ''} ${color}`}>
            <div className="text-xl font-black">#{item.id}</div>
            <div className="truncate text-sm font-bold">{item.name}</div>
            <div className="truncate text-xs opacity-80">{item.station?.neighbourhood || 'Barri desconegut'}</div>
            {activity ? <div className="mt-2 text-xs">
              <p>{activity.starts} {activity.starts === 1 ? 'sortida' : 'sortides'} · {activity.ends} {activity.ends === 1 ? 'arribada' : 'arribades'}</p>
              <p className="mt-1">{activity.trips} {activity.trips === 1 ? 'trajecte' : 'trajectes'} · {activity.days} {activity.days === 1 ? 'dia' : 'dies'}</p>
            </div> : <p className="mt-2 text-xs">Pendent de visitar</p>}
          </button>;
        })}
      </div>
    </section>
    <p className="text-xs leading-relaxed text-gray-500">Les dates, els dies d'ús i les descobertes s'agrupen per l'inici del trajecte, com el filtre de dates.
      {' '}Un trajecte que torna a la mateixa estació compta una vegada com a trajecte i dues com a moviments. Les estacions fora del catàleg també apareixen si són a l'historial.</p>
  </div>;
};
