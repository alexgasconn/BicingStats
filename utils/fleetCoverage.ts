export const coverageLevels = [
  { min: 0, label: '0%', className: 'bg-gray-50 text-gray-500 border-gray-200' },
  { min: 0, label: '>0–<1%', className: 'bg-rose-100 text-rose-900 border-rose-300' },
  { min: 1, label: '1–<3%', className: 'bg-red-200 text-red-900 border-red-300' },
  { min: 3, label: '3–<5%', className: 'bg-orange-200 text-orange-900 border-orange-300' },
  { min: 5, label: '5–<10%', className: 'bg-amber-200 text-amber-900 border-amber-300' },
  { min: 10, label: '10–<15%', className: 'bg-yellow-200 text-yellow-900 border-yellow-300' },
  { min: 15, label: '15–<25%', className: 'bg-yellow-300 text-yellow-950 border-yellow-400' },
  { min: 25, label: '25–<50%', className: 'bg-lime-200 text-lime-900 border-lime-300' },
  { min: 50, label: '50–<90%', className: 'bg-lime-400 text-lime-950 border-lime-500' },
  { min: 90, label: '90–100%', className: 'bg-green-600 text-white border-green-700' },
] as const;

export const getCoverageLevel = (found: number, total: number) => {
  const percent = total > 0 ? (found / total) * 100 : 0;
  if (percent <= 0) return coverageLevels[0];
  return [...coverageLevels].reverse().find(level => percent >= level.min) ?? coverageLevels[0];
};

export const getBikeCounts = (bikes: { id: string; count: number }[]) => {
  const counts = new Map<number, number>();
  bikes.forEach(bike => {
    const id = Number(bike.id.replace(/\D/g, ''));
    if (id > 0 && Number.isSafeInteger(id)) counts.set(id, (counts.get(id) || 0) + bike.count);
  });
  return counts;
};
