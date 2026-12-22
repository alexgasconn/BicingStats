import { useEffect, useState } from 'react';
import { getStations } from '../utils/stations';
import type { Station } from '../utils/stations';

export function useStations() {
  const [stations, setStations] = useState<Station[]>([]);
  const [warning, setWarning] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);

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

  return { stations, warning, loading, retry: () => setAttempt(value => value + 1) };
}
