import type { BicingTrip } from '../types';

// Helper: Normalize string (remove accents, lowercase)
const normalize = (str: string) => str.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

const parseCustomDate = (dateStr: string): Date | null => {
  if (!dateStr) return null;
  // Clean string
  const cleanStr = dateStr.trim();
  const [datePart, timePart] = cleanStr.split(' ');
  if (!datePart) return null;
  
  const [day, month, year] = datePart.split('/');
  if (!day || !month || !year) return null;

  let hour = 0, minute = 0, second = 0;
  if (timePart) {
    const parts = timePart.split(':');
    hour = parseInt(parts[0]) || 0;
    minute = parseInt(parts[1]) || 0;
    second = parseInt(parts[2]) || 0;
  }

  return new Date(
    parseInt(year),
    parseInt(month) - 1,
    parseInt(day),
    hour,
    minute,
    second
  );
};

const parseDuration = (durStr: string): number => {
  if (!durStr) return 0;
  const clean = durStr.toLowerCase().replace(/[^0-9]/g, '');
  return parseInt(clean) || 0;
};

const parseCost = (costStr: string): number | null => {
  if (!costStr || !costStr.trim()) return null;
  if (costStr.trim() === 'N/D') return null;
  let clean = costStr.replace(/[€\s]/g, '');
  if (clean.includes(',')) {
    clean = clean.replace(/\./g, ''); 
    clean = clean.replace(',', '.');
  }
  if (!clean) return null;
  const cost = Number(clean);
  return Number.isFinite(cost) ? cost : null;
};

export const parseCSV = (csvText: string): BicingTrip[] => {
  if (!csvText) return [];
  
  const lines = csvText.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
  const trips: BicingTrip[] = [];

  let headerIndex = -1;
  let separator = ','; 

  // Look for header in first 50 lines
  for (let i = 0; i < Math.min(lines.length, 50); i++) {
    const lineNorm = normalize(lines[i]);
    
    // Check for presence of key column names (normalized)
    // We check for at least 2 strong matches to confirm it's the header
    const hasMatricula = lineNorm.includes('matricula');
    const hasInici = lineNorm.includes('inici');
    const hasLiquidacio = lineNorm.includes('liquidacio');
    const hasImport = lineNorm.includes('import');
    const hasBikeId = lineNorm.includes('bici id');

    if (((hasMatricula || hasBikeId) && hasInici) || (hasLiquidacio && hasInici) || (hasMatricula && hasImport)) {
      headerIndex = i;
      
      const lineRaw = lines[i];
      const tabs = (lineRaw.match(/\t/g) || []).length;
      const semis = (lineRaw.match(/;/g) || []).length;
      const commas = (lineRaw.match(/,/g) || []).length;
      
      if (tabs > commas && tabs > semis) separator = '\t';
      else if (semis > commas && semis > tabs) separator = ';';
      else separator = ',';
      
      break;
    }
  }

  if (headerIndex === -1) {
    throw new Error("No s'ha trobat la capçalera (Matrícula, Data d'inici).");
  }

  const getCols = (line: string) => {
    const columns: string[] = [];
    let value = '';
    let quoted = false;
    for (let i = 0; i < line.length; i++) {
      if (line[i] === '"') {
        if (quoted && line[i + 1] === '"') {
          value += '"';
          i++;
        } else {
          quoted = !quoted;
        }
      } else if (line[i] === separator && !quoted) {
        columns.push(value.trim());
        value = '';
      } else {
        value += line[i];
      }
    }
    columns.push(value.trim());
    return columns;
  };
  
  const rawHeaders = getCols(lines[headerIndex]).map(h => normalize(h));
  
  const getIdx = (patterns: string[]) => rawHeaders.findIndex(h => patterns.some(p => h.includes(p)));

  const idxStart = getIdx(['inici', 'start']);
  const idxEnd = getIdx(['fi', 'end']);
  const idxBike = getIdx(['matricula', 'bike', 'bici id']);
  const idxDuration = getIdx(['unitats', 'durada', 'tiempo', 'time']); // Smou header: "Unitats"
  const originalCostIdx = getIdx(['cost original']);
  const idxCost = originalCostIdx !== -1 ? originalCostIdx : rawHeaders.findIndex(h =>
    (h.includes('import') || h.includes('cost')) && !h.includes('calc'));
  const idxService = getIdx(['servei', 'service']);
  const idxLiquidacio = rawHeaders.findIndex(h => h.includes('liquidacio') || h === 'id');
  const idxOriginId = getIdx(['origen id']);
  const idxOriginName = getIdx(['origen nom']);
  const idxDestinationId = getIdx(['desti id']);
  const idxDestinationName = getIdx(['desti nom']);
  const idxBikeModel = getIdx(['model bici']);
  const idxPropulsion = getIdx(['propulsio bici']);

  for (let i = headerIndex + 1; i < lines.length; i++) {
    const line = lines[i];
    if (!line || !line.trim()) continue;

    const cols = getCols(line);

    // Safety check bounds
    if (idxStart === -1 || !cols[idxStart]) continue;

    // Filter Bicing
    if (idxService > -1) {
      const s = normalize(cols[idxService]);
      if (s && !s.includes('bicing')) continue;
    }

    const startDate = parseCustomDate(cols[idxStart]);
    if (!startDate) continue;

    const endDate = idxEnd > -1 ? parseCustomDate(cols[idxEnd]) : startDate;
    
    // Fix: If duration column says "13 min", parser extracts 13.
    // The column name in user sample is "Unitats".
    const duration = idxDuration > -1 ? parseDuration(cols[idxDuration]) : 0;

    const optional = (idx: number) => idx >= 0 && cols[idx] ? cols[idx] : null;
    const startId = optional(idxOriginId), endId = optional(idxDestinationId);
    const bikeModel = optional(idxBikeModel), propulsionType = optional(idxPropulsion);
    trips.push({
      id: optional(idxLiquidacio) || `row-${i}`,
      startDate,
      endDate: endDate || startDate,
      bikeId: idxBike > -1 ? cols[idxBike] : '?',
      durationMinutes: duration,
      cost: idxCost > -1 ? parseCost(cols[idxCost]) : null,
      service: 'Bicing',
      ...(startId || endId || bikeModel || propulsionType ? { stations: {
        startId, endId, startName: optional(idxOriginName), endName: optional(idxDestinationName),
        bikeModel, propulsionType,
      } } : {})
    });
  }

  return trips;
};