
export interface RawCsvRow {
  [key: string]: string;
}

export interface BicingTrip {
  id: string; 
  startDate: Date;
  endDate: Date;
  bikeId: string; 
  durationMinutes: number;
  cost: number | null;
  service: string; 
  stations?: TripStations;
}

export interface TripStations {
  startId: string | null;
  endId: string | null;
  startName: string | null;
  endName: string | null;
  bikeModel: string | null;
  propulsionType: string | null;
}

export interface TariffRules {
  id: string;
  name: string;
  price: number; // Annual fee
  // 0-30 min
  baseMec: number;
  baseElec: number;
  // 30min - 2h (per 30 min fraction)
  midMec: number;
  midElec: number;
  // > 2h (per hour fraction)
  maxPrice: number;
}

export interface BikeStat {
  id: string;
  count: number;
  mechanical: number;
  electric: number;
  minutes: number;
  usageDates: Date[]; 
  trips: BicingTrip[]; // NEW: Keep full history for specific analysis
  firstUsed: Date;
  lastUsed: Date;
  range: 'old' | 'mid' | 'new'; 
}

export interface TripTypeCounts {
  mechanical: number;
  electric: number;
}

export interface DayStat {
  date: string; 
  formattedDate: string; 
  count: number;
}

export interface DestinyBike {
  id: string;
  gapDays: number;
  dateA: Date;
  dateB: Date;
  totalUses: number;
}

export interface BicingStats {
  totalTrips: number;
  totalMinutes: number;
  totalCost: number;
  uniqueBikes: number;
  repeatedBikes: number;
  averageTime: number; 
  estimatedDistanceKm: number; 
  co2SavedKg: number; 
  
  electricCount: number;
  mechanicalCount: number;
  avgCostPerTripIncludingSub: number; 

  longestStreak: number; 
  topDays: DayStat[]; 
  longestTrips: BicingTrip[]; 
  
  topBikes: BikeStat[]; 
  allBikes: BikeStat[]; // Access to full fleet for searching
  
  destinyBikes: DestinyBike[]; 
  avgIdByMonth: { month: string; label: string; avgId: number; count: number }[]; 
  maxBikeId: number; 
  minBikeId: number; 
  
  busiestWeekday: string;
  busiestHour: string;
  
  tripsByHour: ({ hour: string; count: number } & TripTypeCounts)[];
  tripsByDay: ({ day: string; count: number } & TripTypeCounts)[];
  tripsByMonthName: ({ month: string; count: number } & TripTypeCounts)[];
  
  tripsByDate: ({ date: string; isoDate: string; timestamp: number; count: number } & TripTypeCounts)[];
  tripsByWeek: ({ week: string; label: string; count: number } & TripTypeCounts)[];
  tripsByMonth: ({ month: string; label: string; count: number } & TripTypeCounts)[];
  tripsByYear: ({ year: string; count: number } & TripTypeCounts)[];
  
  heatmap: number[][]; 
}
