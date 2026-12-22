import React, { useState } from 'react';
import { importSmou } from '../utils/smou';
import type { TripStations } from '../types';

interface SmouImportProps {
  onDataLoaded: (contents: string[], details?: Record<string, TripStations>) => void;
}

export const SmouImport: React.FC<SmouImportProps> = ({ onDataLoaded }) => {
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const submit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const email = String(values.get('email') || '').trim();
    const password = String(values.get('password') || '');
    const passwordInput = form.elements.namedItem('password');
    if (passwordInput instanceof HTMLInputElement) passwordInput.value = '';
    if (!email || !password) {
      setError("Introdueix les credencials de Smou.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const { contents, unknownCosts, details, missingDetails } = await importSmou(email, password, new Date('2007-01-01T00:00:00Z'), new Date(), setProgress);
      if (contents.length === 0) {
        setError("No s'han trobat trajectes de Bicing a Smou.");
      } else {
        if (unknownCosts > 0) {
          console.warn(`Cost original no disponible per a ${unknownCosts} trajecte(s) de Smou.`);
        }
        if (missingDetails > 0) {
          console.warn(`Detalls d'estacions no disponibles per a ${missingDetails} trajecte(s) de Smou.`);
        }
        onDataLoaded(contents, details);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "No s'han pogut importar les dades de Smou.");
    } finally {
      setLoading(false);
      setProgress(0);
    }
  };

  return (
    <div className="flex h-full w-full flex-col p-6 bg-white rounded-2xl shadow-xl border border-gray-200">
      <p className="mb-2 text-xs font-bold uppercase tracking-wide text-bicing">Importació automàtica</p>
      <h3 className="text-xl font-bold text-gray-800 mb-2">Connecta amb Smou</h3>
      <p className="text-sm text-gray-600 mb-4">
        Importa tot l'historial disponible des de l'inici de Bicing. Les credencials s'envien directament
        a Smou i no es desen; els trajectes es processen al navegador.
      </p>
      <form onSubmit={submit} className="space-y-3 mt-auto">
        <label className="block text-sm font-medium text-gray-700">
          Correu electrònic
          <input name="email" type="email" required autoComplete="username" disabled={loading}
            className="mt-1 w-full rounded-lg border border-gray-300 p-2" />
        </label>
        <label className="block text-sm font-medium text-gray-700">
          Contrasenya
          <input name="password" type="password" required autoComplete="current-password" disabled={loading}
            className="mt-1 w-full rounded-lg border border-gray-300 p-2" />
        </label>
        <p className="text-xs text-gray-500">
          Es consulten els detalls de cada trajecte per obtenir-ne les estacions. L'historial es desarà en aquest navegador.
          La importació completa pot trigar uns minuts; no cal repetir-la per consultar les dades desades.
          Es comparen intervals per detectar resultats incomplets, però Smou no garanteix que es puguin detectar tots.
        </p>
        <button type="submit" disabled={loading}
          className="w-full rounded-full bg-bicing px-6 py-3 font-bold text-white disabled:opacity-50">
          {loading ? `Important historial: ${progress}%` : 'Importar trajectes'}
        </button>
      </form>
      {error && <p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-600">{error}</p>}
    </div>
  );
};
