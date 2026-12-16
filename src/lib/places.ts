export type Visit = { lat: number; lng: number; paise: number; name: string; vendorId?: string };
export type Place = { lat: number; lng: number; paise: number; visits: number; name: string; vendorId?: string; others: number };

/**
 * Groups payments into places: every payment inside the same ~110 m grid cell is one place, named after the payee seen most often there.
 * Busiest first. ponytail: a shop whose GPS fixes straddle a cell edge splits in two; merge neighbouring cells if that shows up.
 */
export function placesOf(visits: Visit[]): Place[] {
  const cells = new Map<string, { lat: number; lng: number; paise: number; n: number; names: Map<string, { n: number; id?: string }> }>();
  for (const v of visits) {
    const k = `${v.lat.toFixed(3)},${v.lng.toFixed(3)}`;
    const c = cells.get(k) ?? { lat: 0, lng: 0, paise: 0, n: 0, names: new Map() };
    c.lat += v.lat; c.lng += v.lng; c.paise += v.paise; c.n++;
    const nm = c.names.get(v.name) ?? { n: 0, id: v.vendorId };
    nm.n++;
    c.names.set(v.name, nm);
    cells.set(k, c);
  }
  return [...cells.values()]
    .map((c) => {
      const [name, top] = [...c.names].sort((a, b) => b[1].n - a[1].n)[0];
      return { lat: c.lat / c.n, lng: c.lng / c.n, paise: c.paise, visits: c.n, name, vendorId: top.id, others: c.names.size - 1 };
    })
    .sort((a, b) => b.visits - a.visits || b.paise - a.paise);
}
