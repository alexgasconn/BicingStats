import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { Station } from '../utils/stations';
import type { MapRoute } from '../utils/geography';

type Usage = { id: string; name: string; starts: number; ends: number; station?: Station };
const cartoKey = import.meta.env.VITE_CARTO_API_KEY?.trim() || '';

export const StationMap: React.FC<{
  stations: Station[];
  usage: Usage[];
  routes: MapRoute[];
  maxRouteCount: number;
  mode: 'heat' | 'starts' | 'ends' | 'routes';
  onSelect: (id: string) => void;
  onSelectRoute: (route: MapRoute) => void;
}> = ({ stations, usage, routes, maxRouteCount, mode, onSelect, onSelectRoute }) => {
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);
  const [tileError, setTileError] = useState(false);

  useEffect(() => {
    if (!container.current) return;
    const map = L.map(container.current).setView([41.3888, 2.159], 12);
    mapRef.current = map;
    layerRef.current = L.layerGroup().addTo(map);
    return () => { map.remove(); mapRef.current = null; layerRef.current = null; };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    setTileError(false);
    const keyParam = cartoKey ? `?key=${encodeURIComponent(cartoKey)}` : '';
    const tiles = L.tileLayer(`https://{s}.basemaps.cartocdn.com/rastertiles/light_all/{z}/{x}/{y}{r}.png${keyParam}`, {
      subdomains: 'abcd', maxZoom: 20,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>',
    }).addTo(map);
    tiles.on('tileerror', () => setTileError(true));
    return () => { tiles.remove(); };
  }, []);

  useEffect(() => {
    const layer = layerRef.current;
    if (!layer) return;
    layer.clearLayers();
    for (const station of stations) {
      L.circleMarker([station.lat, station.lon], {
        radius: 2, color: '#94a3b8', weight: 0, fillOpacity: 0.6, interactive: false,
      }).addTo(layer);
    }
    if (mode === 'routes') {
      for (const route of [...routes].sort((a, b) => a.count - b.count)) {
        const intensity = maxRouteCount > 1 ? Math.sqrt((route.count - 1) / (maxRouteCount - 1)) : 0;
        const line = L.polyline([
          [route.startStation.lat, route.startStation.lon],
          [route.endStation.lat, route.endStation.lon],
        ], {
          color: `hsl(${35 * (1 - intensity)}, 85%, ${65 - 30 * intensity}%)`,
          weight: 2 + 8 * intensity, opacity: 0.75,
        }).addTo(layer);
        const label = document.createElement('span');
        label.textContent = `${route.start} → ${route.end}: ${route.count} viatges`;
        line.bindTooltip(label, { sticky: true });
        line.on('click', () => onSelectRoute(route));
      }
      const endpoints = new Map<string, Station>();
      routes.forEach(route => {
        endpoints.set(route.startId, route.startStation);
        endpoints.set(route.endId, route.endStation);
      });
      for (const [id, station] of endpoints) {
        const marker = L.circleMarker([station.lat, station.lon], {
          radius: 4, color: '#475569', weight: 1, fillColor: '#ffffff', fillOpacity: 1,
        }).addTo(layer);
        const label = document.createElement('span');
        label.textContent = station.name;
        marker.bindTooltip(label, { direction: 'top' });
        marker.on('click', () => onSelect(id));
      }
      return;
    }
    const value = (item: Usage) => mode === 'starts' ? item.starts : mode === 'ends' ? item.ends : item.starts + item.ends;
    const max = Math.max(1, ...usage.map(value));
    for (const item of usage) {
      if (!item.station || !value(item)) continue;
      const location: L.LatLngExpression = [item.station.lat, item.station.lon];
      const radius = 6 + 17 * Math.sqrt(value(item) / max);
      if (mode === 'heat') {
        L.circleMarker(location, { radius: radius * 2, stroke: false, fillColor: '#f97316', fillOpacity: 0.12, interactive: false }).addTo(layer);
      }
      const color = mode === 'ends' ? '#2563eb' : '#dc2626';
      const marker = L.circleMarker(location, { radius, color, weight: 1, fillColor: color, fillOpacity: mode === 'heat' ? 0.35 : 0.65 }).addTo(layer);
      const label = document.createElement('span');
      label.textContent = `${item.name}: ${item.starts} sortides, ${item.ends} arribades`;
      marker.bindTooltip(label, { direction: 'top' });
      marker.on('click', () => onSelect(item.id));
    }
  }, [stations, usage, routes, maxRouteCount, mode, onSelect, onSelectRoute]);

  return <div className="mt-4">
    {tileError && <p role="alert" className="mb-2 rounded-lg bg-amber-50 p-2 text-sm text-amber-900">No s'han pogut carregar algunes imatges del mapa. Comprova la connexió; les estacions continuen disponibles.</p>}
    <div ref={container} className="z-0 h-[480px] w-full rounded-xl bg-slate-100" aria-label="Mapa de les estacions i rutes de Bicing" />
  </div>;
};
