import Papa from 'papaparse';

export type InfrastructureType = 'reservoir' | 'tower' | 'direct_feed';

export type LabelAnchor = 'top' | 'bottom' | 'left' | 'right';

export interface SupplyAssetLink {
  assetName: string;
  detail?: string;
}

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
  feedsAssetName?: string;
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
  reservoirs: SupplyAssetLink[];
  towers: SupplyAssetLink[];
  directFeeds: SupplyAssetLink[];
  reservoirsRaw: string;
  towersRaw: string;
  directFeedsRaw: string;
  notes: string[];
}

export const JW_SOURCES = [
  {
    label: 'Johannesburg Water: Towers and Reservoirs',
    url: 'https://www.johannesburgwater.co.za/towers-and-reservoirs-2/',
  },
  {
    label: 'Johannesburg Water: Water Towers',
    url: 'https://www.johannesburgwater.co.za/johannesburg-water-towers/',
  },
];

export const SUPPLY_CSV_PUBLIC_PATH =
  '/assets/aistudio/JW_Verified_Water_Supply_Wards_54_55_5e675b09.csv';

export const BUNDLED_SUPPLY_CSV = `Ward,Suburb,JW Reservoirs,JW Towers,JW Direct Feeds (RW Connection),Upstream / Bulk Notes
54,Mondeor,"Crown Gardens Reservoir (Mondeor, Ext. 2, Ext. 5); Alan Manor Reservoir (Mondeor, Ext. 2, Ext. 3)",Crown Gardens Tower (Mondeor Ext. 2),None listed,Eagle Nest Reservoir feeds Alan Manor Reservoir upstream (Eagle Nest table lists Southgate & Mondeor Ext. 4).
54,Suideroord,Crown Gardens Reservoir,Crown Gardens Tower,None listed,Listed under both Crown Gardens Reservoir and Crown Gardens Tower on JW's official tables.
54,Winchester Hills,"Crown Gardens Reservoir (Ext. 1, Ext. 2, Ext. 3)","Crown Gardens Tower (Ext. 2, Ext. 3, Ext. 4, Ext. 5); Forest Hill Tower (Ext. 3)",Winchester Hill Direct Feed (RW1284 - Winchester Hills Ext. 2),Also spans Ward 55. Not listed under Alan Manor Reservoir on JW's register.
54,Crown Gardens,None listed directly (Crown Gardens Reservoir feeds Crown Gardens Tower),Crown Gardens Tower,None listed,"Fed via Crown Gardens Tower (not Hursthill Direct Feed, which serves Crown/Paarlshoop/Riverlea/Mayfair)."
54,Ridgeway,"Crown Gardens Reservoir (Ext. 4, Ext. 5, Ext. 8); Alan Manor Reservoir (Ext. 4)","Crown Gardens Tower (Ridgeway, Ext. 1, Ext. 3, Ext. 4, Ext. 5, Ext. 8)",None listed,"Supply varies by extension across Crown Gardens Reservoir, Alan Manor Reservoir, and Crown Gardens Tower."
54,Ormonde,"Crown Gardens Reservoir (Ormonde, Ext. 1, 3, 5-9, 12, 13, 15, 16, 19, 20, 25-40, 43, 44, Ormonde View)","Crown Gardens Tower (Ormonde, Ext. 12)","Aeroton Direct (RW1113 - Ormonde Ext. 16, 20, 21, 22, 23, 24, Ormonde View)","Main Ormonde is on Crown Gardens Reservoir/Tower; specific extensions (Ext. 16, 20-24, Ormonde View) are on Aeroton Direct (RW1113)."
54,Xavier Reef,Listed under Ormonde (Crown Gardens Reservoir),Listed under Ormonde (Crown Gardens Tower),None listed separately,JW registers list Ormonde extensions rather than Xavier Reef by name.
54,Evans Park,Crown Gardens Reservoir,Crown Gardens Tower,None listed,Listed under both Crown Gardens Reservoir and Crown Gardens Tower.
54,Booysens Reserve,Crown Gardens Reservoir (Booysens Reserve & Ext. 1),None,None listed,Gravity/reservoir supply from Crown Gardens Reservoir.
54,Booysens,Crown Gardens Reservoir,None,None listed,Gravity/reservoir supply from Crown Gardens Reservoir.
54,Theta,"Crown Gardens Reservoir (Theta & Ext. 1, 2, 3, 4, 5, 6)",None,None listed,Gravity/reservoir supply from Crown Gardens Reservoir.
54,Kibler Park,Alan Manor Reservoir; Kibler Park Reservoir,None,None listed,Listed under both Alan Manor Reservoir and Kibler Park Reservoir.
54,Alan Manor,Alan Manor Reservoir,None,None listed,Fed by Alan Manor Reservoir (which receives bulk supply via Eagles Nest Reservoir).
55,Chrisville,None (fed via Forest Hill Tower system),Forest Hill Tower,None listed,Listed on JW's Forest Hill Tower zone table.
55,Haddon,None (fed via Forest Hill Tower system),Forest Hill Tower (Haddon & Ext. 1),None listed,Listed on JW's Forest Hill Tower zone table.
55,Lindberg Park,None (fed via Forest Hill Tower system),Forest Hill Tower,None listed,Listed on JW's Forest Hill Tower zone table.
55,Turf Club,None (fed via Forest Hill Tower system),Forest Hill Tower,None listed,Confirmed on JW's Forest Hill Tower zone table.
55,Robertsham,Crown Gardens Reservoir,Crown Gardens Tower (Robertsham & Ext. 1); Forest Hill Tower (Robertsham),None listed,"Split across Crown Gardens Reservoir, Crown Gardens Tower, and Forest Hill Tower."
55,Gillview,None (fed via towers / direct feed),Crown Gardens Tower (Gillview); Forest Hill Tower (Gillview & Ext. 1),Winchester Hill Direct Feed (RW1284 - Gillview),"Listed across Crown Gardens Tower, Forest Hill Tower, and Winchester Hill Direct Feed (RW1284)."
55,West Turffontein,Crown Gardens Reservoir (West Turffontein & Ext.),Forest Hill Tower (West Turffontein & Ext. 2),None listed,Split between Crown Gardens Reservoir and Forest Hill Tower.
55,Forest Hill,None (fed via Forest Hill Tower system),Forest Hill Tower,None listed,Listed on JW's Forest Hill Tower zone table.
55,Turffontein,Crown Gardens Reservoir,Forest Hill Tower,None listed,Split between Crown Gardens Reservoir and Forest Hill Tower.
55,Winchester Hills,"Crown Gardens Reservoir (Ext. 1, Ext. 2, Ext. 3)","Crown Gardens Tower (Ext. 2, Ext. 3, Ext. 4, Ext. 5); Forest Hill Tower (Ext. 3)",Winchester Hill Direct Feed (RW1284 - Winchester Hills Ext. 2),Also spans Ward 54.`;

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
    id: 'res-crown-gardens',
    name: 'Crown Gardens Reservoir',
    type: 'reservoir',
    lat: -26.25,
    lng: 28.0042,
    x: 348,
    y: 288,
    labelAnchor: 'left',
    locationNote:
      'Primary Ward 54 & West/Central Ward 55 JW reservoir in Crown Gardens. Also feeds Crown Gardens Tower upstream.',
  },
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
      'JW reservoir serving Alan Manor, Mondeor (Ext. 2 & 3), Ridgeway (Ext. 4), and Kibler Park. Receives bulk supply upstream from Eagle Nest Reservoir.',
  },
  {
    id: 'res-eagle-nest',
    name: 'Eagle Nest Reservoir',
    type: 'reservoir',
    lat: -26.2845,
    lng: 27.9885,
    x: 196,
    y: 422,
    labelAnchor: 'left',
    feedsAssetName: 'Alan Manor Reservoir',
    locationNote:
      'Upstream JW reservoir feeding Alan Manor Reservoir. Official Eagle Nest zone table lists Southgate and Mondeor Ext. 4.',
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
    locationNote: 'JW storage reservoir serving Kibler Park in southern Ward 54.',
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
      'Elevated JW water tower fed by Crown Gardens Reservoir, serving Crown Gardens, Mondeor (Ext. 2), Suideroord, Ridgeway, Ormonde, Evans Park, Winchester Hills, Robertsham, and Gillview.',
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
      'Elevated JW water tower serving Forest Hill, Chrisville, Haddon, Lindberg Park, Turf Club, Turffontein, West Turffontein, Robertsham, Gillview, and Winchester Hills (Ext. 3).',
  },
  {
    id: 'feed-winchester-hill',
    name: 'Winchester Hill Direct Feed (RW1284)',
    type: 'direct_feed',
    lat: -26.2662,
    lng: 28.0145,
    x: 492,
    y: 348,
    labelAnchor: 'top',
    locationNote:
      'Rand Water direct connection RW1284 serving Winchester Hills (Ext. 2) and Gillview.',
  },
  {
    id: 'feed-aeroton',
    name: 'Aeroton Direct (RW1113)',
    type: 'direct_feed',
    lat: -26.2533,
    lng: 27.9747,
    x: 118,
    y: 276,
    labelAnchor: 'bottom',
    isEdgeOrigin: true,
    locationNote:
      'Rand Water direct connection RW1113 from Aeroton serving Ormonde Ext. 16, 20, 21, 22, 23, 24, and Ormonde View.',
  },
];

export const INFRASTRUCTURE_BY_NAME: Record<string, InfrastructureAsset> = Object.fromEntries(
  INFRASTRUCTURE_ASSETS.map((asset) => [asset.name, asset])
);

const KNOWN_RESERVOIRS = ['Crown Gardens Reservoir', 'Alan Manor Reservoir', 'Kibler Park Reservoir'];
const KNOWN_TOWERS = ['Crown Gardens Tower', 'Forest Hill Tower'];
const KNOWN_DIRECT_FEEDS = [
  'Winchester Hill Direct Feed (RW1284)',
  'Aeroton Direct (RW1113)',
];

function extractDetail(token: string, canonicalName: string): string | undefined {
  const lowerToken = token.toLowerCase();
  const lowerName = canonicalName.toLowerCase();

  if (lowerToken.startsWith('listed under ormonde')) {
    return 'Listed under Ormonde';
  }

  // Handle "Winchester Hill Direct Feed (RW1284 - Winchester Hills Ext. 2)"
  // or "Aeroton Direct (RW1113 - Ormonde Ext. ...)"
  const rwPrefixMatch = /\(RW\d+\s*-\s*([^)]+)\)/i.exec(token);
  if (rwPrefixMatch) {
    return rwPrefixMatch[1].trim();
  }

  const idx = lowerToken.indexOf(lowerName);
  if (idx === -1) return undefined;
  const after = token.slice(idx + canonicalName.length).trim();
  const parenMatch = /^\((.+)\)$/.exec(after);
  if (parenMatch) {
    return parenMatch[1].trim();
  }
  return undefined;
}

function parseFieldLinks(rawCell: string | undefined, knownNames: string[]): SupplyAssetLink[] {
  const text = (rawCell ?? '').trim();
  if (!text) return [];
  if (/^none\b/i.test(text)) return [];

  const tokens = text
    .split(';')
    .map((t) => t.trim())
    .filter(Boolean);

  const results: SupplyAssetLink[] = [];
  for (const token of tokens) {
    if (/^none\b/i.test(token)) continue;
    const matched = knownNames.find((name) => {
      if (token.toLowerCase().includes(name.toLowerCase())) return true;
      // Match base prefix before "(RW...)" for Direct Feeds
      const base = name.replace(/\s*\(RW\d+\)\s*$/i, '').toLowerCase();
      return token.toLowerCase().includes(base);
    });
    if (matched) {
      results.push({
        assetName: matched,
        detail: extractDetail(token, matched),
      });
    }
  }
  return results;
}

function mergeAssetLinks(existing: SupplyAssetLink[], incoming: SupplyAssetLink[]): SupplyAssetLink[] {
  const byName = new Map<string, SupplyAssetLink>();
  for (const item of existing) {
    byName.set(item.assetName, { ...item });
  }
  for (const item of incoming) {
    const prev = byName.get(item.assetName);
    if (!prev) {
      byName.set(item.assetName, { ...item });
    } else if (item.detail && prev.detail && item.detail !== prev.detail) {
      prev.detail = `${prev.detail}; ${item.detail}`;
    } else if (item.detail && !prev.detail) {
      prev.detail = item.detail;
    }
  }
  return Array.from(byName.values());
}

function mergeUniqueStrings(existing: string[], incoming: string[]): string[] {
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

    const reservoirsRaw = (row['JW Reservoirs'] ?? '').trim();
    const towersRaw = (row['JW Towers'] ?? '').trim();
    const directFeedsRaw = (row['JW Direct Feeds (RW Connection)'] ?? '').trim();
    const noteText = (row['Upstream / Bulk Notes'] ?? '').trim();

    const reservoirs = parseFieldLinks(reservoirsRaw, KNOWN_RESERVOIRS);
    const towers = parseFieldLinks(towersRaw, KNOWN_TOWERS);
    const directFeeds = parseFieldLinks(directFeedsRaw, KNOWN_DIRECT_FEEDS);

    const isCrossWardOnly = /^Also spans Ward (54|55)\.?$/i.test(noteText);
    const notes = noteText && !isCrossWardOnly ? [noteText] : [];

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
        directFeeds,
        reservoirsRaw: reservoirsRaw || 'None listed',
        towersRaw: towersRaw || 'None',
        directFeedsRaw: directFeedsRaw || 'None listed',
        notes,
      });
    } else {
      const wards = existing.wards.includes(wardRaw)
        ? existing.wards
        : ([...existing.wards, wardRaw].sort() as Array<'54' | '55'>);
      existing.wards = wards;
      existing.wardLabel = wards.length > 1 ? `Wards ${wards.join(' & ')}` : `Ward ${wards[0]}`;
      existing.reservoirs = mergeAssetLinks(existing.reservoirs, reservoirs);
      existing.towers = mergeAssetLinks(existing.towers, towers);
      existing.directFeeds = mergeAssetLinks(existing.directFeeds, directFeeds);
      existing.notes = mergeUniqueStrings(existing.notes, notes);
    }
  }

  return Array.from(bySuburb.values()).sort((a, b) => a.suburb.localeCompare(b.suburb));
}

export function getSuburbInfrastructureNames(record: SuburbSupplyRecord): string[] {
  return [
    ...record.reservoirs.map((r) => r.assetName),
    ...record.towers.map((t) => t.assetName),
    ...record.directFeeds.map((d) => d.assetName),
  ];
}
