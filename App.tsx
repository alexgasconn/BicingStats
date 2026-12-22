import React, { useEffect, useState } from 'react';
import { FileUpload } from './components/FileUpload';
import { SmouImport } from './components/SmouImport';
import { Dashboard } from './components/Dashboard';
import { parseCSV } from './utils/parser';
import { BicingTrip, TripStations } from './types';
import { deduplicateTrips } from './utils/deduplicateTrips';
import { deleteHistory, loadHistory, saveHistory } from './utils/localHistory';

const App: React.FC = () => {
  const [trips, setTrips] = useState<BicingTrip[] | null>(null);
  const [savedTrips, setSavedTrips] = useState<BicingTrip[] | null>(null);
  const [storageError, setStorageError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    loadHistory().then(saved => { if (active) setSavedTrips(saved); }).catch(error => {
      console.error("No s'ha pogut llegir l'historial local", error);
      if (active) setStorageError("No s'ha pogut llegir l'historial local del navegador.");
    });
    return () => { active = false; };
  }, []);

  const handleDataLoaded = async (csvContents: string[], details: Record<string, TripStations> = {}) => {
    try {
      let allTrips: BicingTrip[] = [];
      
      // 1. Parse all files
      csvContents.forEach(content => {
        const parsed = parseCSV(content).map(trip => details[trip.id] ? { ...trip, stations: details[trip.id] } : trip);
        allTrips = [...allTrips, ...parsed];
      });

      if (allTrips.length === 0) {
        alert("S'han llegit els fitxers però no s'han trobat trajectes de Bicing. Revisa que siguin exportacions correctes de Smou.");
        return;
      }

      const uniqueTrips = deduplicateTrips(allTrips);

      // Optional: Inform user if duplicates were removed
      if (uniqueTrips.length < allTrips.length) {
        console.log(`Eliminats ${allTrips.length - uniqueTrips.length} duplicats.`);
      }

      setTrips(uniqueTrips);
      try {
        await saveHistory(uniqueTrips);
        setSavedTrips(uniqueTrips);
        setStorageError(null);
      } catch (error) {
        console.error("No s'ha pogut desar l'historial local", error);
        setStorageError("No s'ha pogut desar l'historial; només estarà disponible fins que tanquis o recarreguis la pàgina.");
      }
    } catch (error) {
      console.error("Failed to parse", error);
      alert("Error processant les dades: " + (error instanceof Error ? error.message : "Error desconegut"));
    }
  };

  const handleReset = () => {
    setTrips(null);
  };

  const handleDeleteHistory = async () => {
    if (!window.confirm("Vols esborrar l'historial desat en aquest navegador? Les dades originals de Smou no es modificaran.")) return;
    try {
      await deleteHistory();
      setSavedTrips(null);
      setStorageError(null);
    } catch (error) {
      console.error("No s'ha pogut esborrar l'historial local", error);
      setStorageError("No s'ha pogut esborrar l'historial local.");
    }
  };

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col font-sans">
      {/* Navbar decoration */}
      <div className="h-2 w-full bg-bicing"></div>
      
      <main className="flex-grow flex flex-col">
        {storageError && <p role="alert" className="mx-auto mt-4 max-w-lg rounded-lg bg-red-50 p-3 text-sm text-red-700">{storageError}</p>}
        {!trips ? (
          <div className="flex-grow flex flex-col items-center justify-center p-4 animate-in fade-in zoom-in duration-500">
             <div className="text-center mb-10 mt-10">
               <h1 className="text-4xl md:text-6xl font-black text-gray-900 mb-4 tracking-tighter">
                 BICING <span className="text-bicing">WRAPPED</span>
               </h1>
               <p className="text-xl text-gray-500 max-w-xl mx-auto">
                 La teva vida en bici, visualitzada. Dades 100% privades.
               </p>
             </div>
             
             {savedTrips && (
               <section aria-labelledby="saved-history-title" className="w-full max-w-5xl mb-8 rounded-2xl border-2 border-bicing bg-white p-6 shadow-lg">
                 <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
                   <div>
                     <p className="mb-1 text-xs font-bold uppercase tracking-wide text-bicing">Ja tens dades desades</p>
                     <h2 id="saved-history-title" className="text-xl font-bold text-gray-900">Continua amb el teu historial</h2>
                     <p className="mt-2 text-sm text-gray-600">
                       {savedTrips.length} trajectes disponibles en aquest navegador. No cal tornar a importar-los ni connectar amb Smou.
                     </p>
                   </div>
                   <button onClick={() => setTrips(savedTrips)} className="shrink-0 rounded-full bg-bicing px-6 py-3 font-bold text-white hover:bg-red-700">
                     Utilitzar les dades desades
                   </button>
                 </div>
                 <button onClick={handleDeleteHistory} className="mt-4 text-xs text-gray-500 underline hover:text-red-700">Esborrar l'historial d'aquest navegador</button>
               </section>
             )}

             <section aria-labelledby="import-options-title" className="w-full max-w-5xl">
               <div className="mb-5 text-center">
                 <h2 id="import-options-title" className="text-2xl font-bold text-gray-900">
                   {savedTrips ? 'Vols importar dades de nou?' : 'Com vols carregar les teves dades?'}
                 </h2>
                 <p className="mt-2 text-sm text-gray-600">Tria la importació automàtica o puja els fitxers que ja tens.</p>
               </div>
               <div className="grid items-stretch gap-6 md:grid-cols-2">
                 <SmouImport onDataLoaded={handleDataLoaded} />
                 <FileUpload onDataLoaded={handleDataLoaded} />
               </div>
               <p className="mt-5 text-center text-xs text-gray-500">
                 Les dades importades substitueixen l'historial desat en aquest navegador. La propera vegada, fes servir el botó «Utilitzar les dades desades».
               </p>
             </section>
             
             {/* INSTRUCTIONS SECTION */}
             <div className="mt-16 max-w-5xl w-full bg-white rounded-2xl shadow-sm border border-gray-100 p-8 md:p-12">
                <div className="flex flex-col md:flex-row gap-12">
                  {/* Step by Step */}
                  <div className="flex-1">
                    <h3 className="text-2xl font-bold text-gray-800 mb-6 flex items-center gap-3">
                      <span className="bg-bicing text-white rounded-full w-8 h-8 flex items-center justify-center text-sm">1</span>
                      Com baixar les dades
                    </h3>
                    <ol className="space-y-4 text-gray-600 relative border-l-2 border-gray-100 ml-3 pl-6">
                      <li className="relative">
                        <div className="absolute -left-[31px] top-1 w-4 h-4 rounded-full bg-gray-200 border-2 border-white"></div>
                        Entra a la web de <strong>smou.cat</strong> i accedeix a la teva <strong>Zona d'Usuari</strong>.
                      </li>
                      <li className="relative">
                         <div className="absolute -left-[31px] top-1 w-4 h-4 rounded-full bg-gray-200 border-2 border-white"></div>
                        Al menú lateral esquerre, clica a <strong>Consum</strong> i selecciona la pestanya superior <strong>Activitat</strong>.
                      </li>
                      <li className="relative">
                         <div className="absolute -left-[31px] top-1 w-4 h-4 rounded-full bg-gray-200 border-2 border-white"></div>
                        A la dreta, obre el desplegable <strong>Filtres</strong>.
                      </li>
                      <li className="relative">
                         <div className="absolute -left-[31px] top-1 w-4 h-4 rounded-full bg-gray-200 border-2 border-white"></div>
                        A "Servei", marca només <strong>Bicing</strong>.
                      </li>
                      <li className="relative">
                         <div className="absolute -left-[31px] top-1 w-4 h-4 rounded-full bg-gray-200 border-2 border-white"></div>
                        Selecciona el rang de dates (ex: Tot el 2024, o des del 2020) i clica <strong>Cercar</strong>.
                      </li>
                    </ol>
                  </div>

                  {/* Export & Import */}
                  <div className="flex-1">
                    <h3 className="text-2xl font-bold text-gray-800 mb-6 flex items-center gap-3">
                      <span className="bg-gray-800 text-white rounded-full w-8 h-8 flex items-center justify-center text-sm">2</span>
                      Exportació i Visualització
                    </h3>
                    
                    <div className="space-y-6">
                      <div className="bg-yellow-50 p-5 rounded-xl border border-yellow-100">
                        <h4 className="font-bold text-gray-800 mb-2 flex items-center gap-2">
                           ⚠️ El botó màgic
                        </h4>
                        <p className="text-sm text-gray-600 mb-2">
                          Un cop carregada la taula a Smou, busca la icona petita d'<strong>Excel (XLS)</strong> just a sobre o sota de la llista de resultats (a la dreta).
                        </p>
                        <p className="text-xs text-gray-500 italic">
                          No facis servir el PDF, necessitem l'Excel per calcular les estadístiques!
                        </p>
                      </div>

                      <div className="bg-gray-50 p-5 rounded-xl border border-gray-100">
                        <h4 className="font-bold text-gray-800 mb-2">Tens molts anys d'història?</h4>
                        <ul className="text-sm text-gray-600 space-y-2">
                          <li className="flex gap-2 items-start">
                            <span className="text-bicing font-bold">»</span>
                            <span>Si Smou divideix els resultats en pàgines, hauràs de baixar un Excel per cada pàgina o rang d'anys.</span>
                          </li>
                          <li className="flex gap-2 items-start">
                            <span className="text-bicing font-bold">»</span>
                            <span><strong>No pateixis!</strong> Selecciona TOTS els fitxers de cop quan els pugis aquí. Nosaltres els ajuntarem i traurem els repetits.</span>
                          </li>
                        </ul>
                      </div>
                    </div>
                  </div>
                </div>
             </div>

             <div className="mt-8 text-center text-gray-400 text-xs max-w-md">
               <p>Privadesa total: El processament es fa localment al teu navegador.</p>
             </div>
          </div>
        ) : (
          <Dashboard trips={trips} onReset={handleReset} />
        )}
      </main>
      
      <footer className="py-6 text-center text-gray-400 text-sm border-t border-gray-200 bg-white mt-auto">
        <p>Fet amb ❤️ per a Barcelona. No afiliat a Bicing ni Smou.</p>
      </footer>
    </div>
  );
};

export default App;