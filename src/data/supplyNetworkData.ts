import Papa from 'papaparse';

export type InfrastructureType = 'reservoir' | 'tower' | 'pump_station' | 'direct_feed';

export type LabelAnchor = 'top' | 'bottom' | 'left' | 'right';

export interface InfrastructureAsset {
  id: string;
  name: string;
  type: InfrastructureType;
  lat: number;
  lng: number;
  x: number;
  y: number;
  labelAnchor: LabelAnchor;
  isEdgeOrigin?: boolean;
  locationNote: string;
}

export interface SuburbSupplyRecord {
  suburb: string;
  wards: Array<'54' | '55'>;
  wardLabel: string;
  lat: number;
  lng: number;
  x: number;
  y: number;
  labelAnchor: LabelAnchor;
  reservoirs: string[];
  towers: string[];
  pumpStations: string[];
  directFeeds: string[];
  notes: string[];
}

export const SUPPLY_CSV_PUBLIC_PATH =
  '/assets/aistudio/Ward_54___55_Water_Supply_by_Suburb_1f481e53.csv';

export const BUNDLED_SUPPLY_CSV = `Ward,Suburb,Reservoirs,Towers,Pump Stations,Direct Feeds,Notes
54,Mondeor,"Alan Manor Reservoir, Crown Gardens Reservoir, Eagle Nest Reservoir",Crown Gardens Tower,"Eikenhof Pump Station, Zwartkopjes Pump Station",Winchester Hill Direct Feed,
54,Suideroord,Crown Gardens Reservoir,Crown Gardens Tower,"Eikenhof Pump Station, Zwartkopjes Pump Station",Winchester Hill Direct Feed,
54,Winchester Hills,"Alan Manor Reservoir, Crown Gardens Reservoir","Crown Gardens Tower, Forest Hill Tower","Eikenhof Pump Station, Zwartkopjes Pump Station",Winchester Hill Direct Feed,Also in Ward 55
54,Crown Gardens,,Crown Gardens Tower,,Hursthill Direct Feed,
54,Ridgeway,"Alan Manor Reservoir, Crown Gardens Reservoir",Crown Gardens Tower,"Eikenhof Pump Station, Zwartkopjes Pump Station",,
54,Ormonde,Crown Gardens Reservoir,Crown Gardens Tower,"Eikenhof Pump Station, Zwartkopjes Pump Station",Aeroton Direct Feed,
54,Xavier Reef,Crown Gardens Reservoir,Crown Gardens Tower,"Eikenhof Pump Station, Zwartkopjes Pump Station",Aeroton Direct Feed,"Falls within Ormonde, same supply"
54,Evans Park,Crown Gardens Reservoir,Crown Gardens Tower,"Eikenhof Pump Station, Zwartkopjes Pump Station",,
54,Booysens Reserve,Crown Gardens Reservoir,,"Eikenhof Pump Station, Zwartkopjes Pump Station",,
54,Booysens,Crown Gardens Reservoir,,"Eikenhof Pump Station, Zwartkopjes Pump Station",RW Abattoir Market Direct Feed,
54,Theta,Crown Gardens Reservoir,,"Eikenhof Pump Station, Zwartkopjes Pump Station",,
54,Kibler Park,"Alan Manor Reservoir, Kibler Park Reservoir",,"Eikenhof Pump Station, Zwartkopjes Pump Station",,
54,Alan Manor,"Alan Manor Reservoir, Eagle Nest Reservoir",,"Eikenhof Pump Station, Zwartkopjes Pump Station",,
55,Chrisville,,,,,Awaiting screenshot
55,Chrisville,,Forest Hill Tower,Zwartkopjes Pump Station,,
55,Haddon,,Forest Hill Tower,Zwartkopjes Pump Station,,
55,Lindberg Park,,Forest Hill Tower,Zwartkopjes Pump Station,,
55,Turf Club,,Forest Hill Tower,"Hector Norris Pump Station, Zwartkopjes Pump Station",RW Abattoir Market Direct Feed,
55,Robertsham,Crown Gardens Reservoir,"Crown Gardens Tower, Forest Hill Tower","Eikenhof Pump Station, Zwartkopjes Pump Station",,
55,Gillview,,"Crown Gardens Tower, Forest Hill Tower",Zwartkopjes Pump Station,Winchester Hill Direct Feed,
55,West Turffontein,Crown Gardens Reservoir,Forest Hill Tower,"Eikenhof Pump Station, Zwartkopjes Pump Station",RW Abattoir Market Direct Feed,
55,Forest Hill,,Forest Hill Tower,"Hector Norris Pump Station, Zwartkopjes Pump Station",,
55,Turffontein,Crown Gardens Reservoir,Forest Hill Tower,"Eikenhof Pump Station, Hector Norris Pump Station, Zwartkopjes Pump Station",RW Abattoir Market Direct Feed,
55,Winchester Hills,"Alan Manor Reservoir, Crown Gardens Reservoir","Crown Gardens Tower, Forest Hill Tower","Eikenhof Pump Station, Zwartkopjes Pump Station",Winchester Hill Direct Feed,Also in Ward 54`;

// Geographically faithful schematic coordinates on a 1000 x 640 canvas
// (North at top, South at bottom, West on left, East on right)
export const SUBURB_POSITIONS: Record<
  string,
  { lat: number; lng: number; x: number; y: number; labelAnchor: LabelAnchor }
> = {
  Booysens: { lat: -26.2305, lng: 28.025, x: 545, y: 112, labelAnchor: 'top' },
  'Booysens Reserve': { lat: -26.2308, lng: 28.0122, x: 432, y: 120, labelAnchor: 'top' },
  Theta: { lat: -26.236, lng: 28.0039, x: 356, y: 158, labelAnchor: 'top' },
  'Xavier Reef': { lat: -26.2418, lng: 27.9888, x: 215, y: 185, labelAnchor: 'top' },
  'Evans Park': { lat: -26.244, lng: 28.002, x: 342, y: 212, labelAnchor: 'right' },
  Ormonde: { lat: -26.2469, lng: 27.9941, x: 245, y: 242, labelAnchor: 'left' },
  'Crown Gardens': { lat: -26.2518, lng: 28.0074, x: 405, y: 266, labelAnchor: 'right' },
  Ridgeway: { lat: -26.2646, lng: 27.9962, x: 256, y: 332, labelAnchor: 'left' },
  Mondeor: { lat: -26.2725, lng: 28.0048, x: 358, y: 392, labelAnchor: 'bottom' },
  'Alan Manor': { lat: -26.2861, lng: 27.9922, x: 252, y: 468, labelAnchor: 'left' },
  'Kibler Park': { lat: -26.3122, lng: 28.0086, x: 382, y: 572, labelAnchor: 'bottom' },
  Suideroord: { lat: -26.2725, lng: 28.0281, x: 586, y: 446, labelAnchor: 'bottom' },
  'Winchester Hills': { lat: -26.2683, lng: 28.0179, x: 486, y: 404, labelAnchor: 'bottom' },
  Robertsham: { lat: -26.2428, lng: 28.0164, x: 518, y: 202, labelAnchor: 'top' },
  'Turf Club': { lat: -26.248, lng: 28.032, x: 646, y: 212, labelAnchor: 'top' },
  Turffontein: { lat: -26.2446, lng: 28.0397, x: 760, y: 186, labelAnchor: 'right' },
  'West Turffontein': { lat: -26.2523, lng: 28.0272, x: 598, y: 258, labelAnchor: 'left' },
  'Lindberg Park': { lat: -26.253, lng: 28.032, x: 696, y: 266, labelAnchor: 'right' },
  'Forest Hill': { lat: -26.2562, lng: 28.0405, x: 786, y: 318, labelAnchor: 'right' },
  Haddon: { lat: -26.2569, lng: 28.034, x: 710, y: 342, labelAnchor: 'bottom' },
  Chrisville: { lat: -26.2583, lng: 28.0244, x: 596, y: 332, labelAnchor: 'left' },
  Gillview: { lat: -26.2639, lng: 28.0264, x: 634, y: 388, labelAnchor: 'bottom' },
};

export const INFRASTRUCTURE_ASSETS: InfrastructureAsset[] = [
  {
    id: 'res-alan-manor',
    name: 'Alan Manor Reservoir',
    type: 'reservoir',
    lat: -26.2817,
    lng: 27.9932,
    x: 286,
    y: 432,
    labelAnchor: 'right',
    locationNote:
      'Johannesburg Water reservoir complex serving Alan Manor, Mondeor, Ridgeway, Winchester Hills, and Kibler Park.',
  },
  {
    id: 'res-crown-gardens',
    name: 'Crown Gardens Reservoir',
    type: 'reservoir',
    lat: -26.25,
    lng: 28.0042,
    x: 348,
    y: 288,
    labelAnchor: 'left',
    locationNote:
      'Primary Ward 54 & West/Central Ward 55 storage reservoir in the Crown Gardens / Southdale corridor.',
  },
  {
    id: 'res-eagle-nest',
    name: 'Eagle Nest Reservoir',
    type: 'reservoir',
    lat: -26.2845,
    lng: 27.9885,
    x: 214,
    y: 422,
    labelAnchor: 'left',
    locationNote: 'Southern Johannesburg Water storage reservoir feeding Mondeor and Alan Manor.',
  },
  {
    id: 'res-kibler-park',
    name: 'Kibler Park Reservoir',
    type: 'reservoir',
    lat: -26.304,
    lng: 28.006,
    x: 368,
    y: 526,
    labelAnchor: 'right',
    locationNote: 'Local storage reservoir serving Kibler Park in southern Ward 54.',
  },
  {
    id: 'twr-crown-gardens',
    name: 'Crown Gardens Tower',
    type: 'tower',
    lat: -26.2482,
    lng: 28.0058,
    x: 424,
    y: 306,
    labelAnchor: 'bottom',
    locationNote:
      'Elevated water tower providing head pressure across Ward 54 plus Robertsham and Gillview in Ward 55.',
  },
  {
    id: 'twr-forest-hill',
    name: 'Forest Hill Tower',
    type: 'tower',
    lat: -26.254,
    lng: 28.0389,
    x: 742,
    y: 294,
    labelAnchor: 'top',
    locationNote:
      'Elevated water tower serving Forest Hill, Turffontein corridor suburbs, Chrisville, Gillview, Robertsham, and Winchester Hills.',
  },
  {
    id: 'pump-eikenhof',
    name: 'Eikenhof Pump Station',
    type: 'pump_station',
    lat: -26.3091,
    lng: 27.9745,
    x: 132,
    y: 544,
    labelAnchor: 'right',
    isEdgeOrigin: true,
    locationNote:
      'Rand Water bulk pump station south-west of Kibler Park supplying Johannesburg South reservoirs and zones.',
  },
  {
    id: 'pump-zwartkopjes',
    name: 'Zwartkopjes Pump Station',
    type: 'pump_station',
    lat: -26.3533,
    lng: 28.0597,
    x: 842,
    y: 562,
    labelAnchor: 'left',
    isEdgeOrigin: true,
    locationNote:
      'Rand Water bulk pump station south-east of Ward 55 feeding Johannesburg South infrastructure.',
  },
  {
    id: 'pump-hector-norris',
    name: 'Hector Norris Pump Station',
    type: 'pump_station',
    lat: -26.2324,
    lng: 28.0516,
    x: 822,
    y: 122,
    labelAnchor: 'bottom',
    locationNote:
      'Johannesburg Water pump station near Hector Norris Park serving Forest Hill, Turf Club, and Turffontein.',
  },
  {
    id: 'feed-winchester-hill',
    name: 'Winchester Hill Direct Feed',
    type: 'direct_feed',
    lat: -26.2662,
    lng: 28.0145,
    x: 488,
    y: 348,
    labelAnchor: 'top',
    locationNote: 'Direct bulk feed serving Mondeor, Suideroord, Winchester Hills, and Gillview.',
  },
  {
    id: 'feed-hursthill',
    name: 'Hursthill Direct Feed',
    type: 'direct_feed',
    lat: -26.177,
    lng: 27.995,
    x: 344,
    y: 52,
    labelAnchor: 'right',
    isEdgeOrigin: true,
    locationNote: 'Direct supply feed from the Hursthill system (north) feeding Crown Gardens.',
  },
  {
    id: 'feed-aeroton',
    name: 'Aeroton Direct Feed',
    type: 'direct_feed',
    lat: -26.2533,
    lng: 27.9747,
    x: 118,
    y: 276,
    labelAnchor: 'bottom',
    isEdgeOrigin: true,
    locationNote:
      'Direct industrial/bulk supply feed from Aeroton (west) serving Ormonde and Xavier Reef.',
  },
  {
    id: 'feed-rw-abattoir',
    name: 'RW Abattoir Market Direct Feed',
    type: 'direct_feed',
    lat: -26.2298,
    lng: 28.0799,
    x: 874,
    y: 234,
    labelAnchor: 'left',
    isEdgeOrigin: true,
    locationNote:
      'Rand Water Abattoir / City Deep Fresh Produce Market direct feed (east) serving Booysens, Turf Club, West Turffontein, and Turffontein.',
  },
];

export const INFRASTRUCTURE_BY_NAME: Record<string, InfrastructureAsset> = Object.fromEntries(
  INFRASTRUCTURE_ASSETS.map((asset) => [asset.name, asset])
);

function splitCommaList(raw: string | undefined): string[] {
  if (!raw) return [];
  return raw
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);
}

function mergeUnique(existing: string[], incoming: string[]): string[] {
  const set = new Set(existing);
  for (const item of incoming) {
    set.add(item);
  }
  return Array.from(set);
}

export function parseSupplyCsv(csvText: string): SuburbSupplyRecord[] {
  const parsed = Papa.parse<Record<string, string>>(csvText, {
    header: true,
    skipEmptyLines: true,
    transformHeader: (h) => h.trim(),
  });

  const bySuburb = new Map<string, SuburbSupplyRecord>();

  for (const row of parsed.data) {
    const suburb = (row.Suburb ?? '').trim();
    const wardRaw = (row.Ward ?? '').trim();
    if (!suburb || (wardRaw !== '54' && wardRaw !== '55')) continue;

    const pos = SUBURB_POSITIONS[suburb] ?? {
      lat: -26.26,
      lng: 28.015,
      x: 500,
      y: 320,
      labelAnchor: 'bottom' as LabelAnchor,
    };
    const reservoirs = splitCommaList(row.Reservoirs);
    const towers = splitCommaList(row.Towers);
    const pumpStations = splitCommaList(row['Pump Stations']);
    const directFeeds = splitCommaList(row['Direct Feeds']);
    const noteText = (row.Notes ?? '').trim();
    const isCrossWardNote = /^Also in Ward (54|55)$/i.test(noteText);
    const notes = noteText && !isCrossWardNote ? [noteText] : [];

    const existing = bySuburb.get(suburb);
    if (!existing) {
      bySuburb.set(suburb, {
        suburb,
        wards: [wardRaw],
        wardLabel: `Ward ${wardRaw}`,
        lat: pos.lat,
        lng: pos.lng,
        x: pos.x,
        y: pos.y,
        labelAnchor: pos.labelAnchor,
        reservoirs,
        towers,
        pumpStations,
        directFeeds,
        notes,
      });
    } else {
      const wards = existing.wards.includes(wardRaw)
        ? existing.wards
        : ([...existing.wards, wardRaw].sort() as Array<'54' | '55'>);
      existing.wards = wards;
      existing.wardLabel = wards.length > 1 ? `Wards ${wards.join(' & ')}` : `Ward ${wards[0]}`;
      existing.reservoirs = mergeUnique(existing.reservoirs, reservoirs);
      existing.towers = mergeUnique(existing.towers, towers);
      existing.pumpStations = mergeUnique(existing.pumpStations, pumpStations);
      existing.directFeeds = mergeUnique(existing.directFeeds, directFeeds);
      existing.notes = mergeUnique(existing.notes, notes);
    }
  }

  return Array.from(bySuburb.values()).sort((a, b) => a.suburb.localeCompare(b.suburb));
}

export function getSuburbInfrastructureNames(record: SuburbSupplyRecord): string[] {
  return [
    ...record.reservoirs,
    ...record.towers,
    ...record.pumpStations,
    ...record.directFeeds,
  ];
}
