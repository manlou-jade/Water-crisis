function jhbIsoDaysAgo(daysAgo: number, hour: number, minute: number): string {
  const now = new Date();
  const target = new Date(now.getTime() - daysAgo * 86400000);
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Johannesburg',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const parts = formatter.formatToParts(target);
  const y = parts.find((p) => p.type === 'year')?.value ?? '2026';
  const m = parts.find((p) => p.type === 'month')?.value ?? '01';
  const d = parts.find((p) => p.type === 'day')?.value ?? '01';
  const hh = String(hour).padStart(2, '0');
  const mm = String(minute).padStart(2, '0');
  return `${y}-${m}-${d}T${hh}:${mm}:00+02:00`;
}

function utcIsoHoursAgo(hoursAgo: number): string {
  const d = new Date(Date.now() - hoursAgo * 3600000);
  return d.toISOString().replace(/\.\d{3}Z$/, 'Z');
}

function csvEscape(val: string | number): string {
  const s = String(val);
  if (/[",\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

interface RawSampleNote {
  suburb: string;
  ward: string;
  daysAgo: number;
  hour: number;
  minute: number;
  body: string;
  streets: string;
  infrastructure: string;
  supply_issue: 0 | 1;
  source_type: 'official_mention' | 'other';
}

const SAMPLE_NOTE_DEFS: RawSampleNote[] = [
  {
    suburb: 'Mondeor',
    ward: '54',
    daysAgo: 0,
    hour: 7,
    minute: 25,
    body: 'No water since 22:00 last night along Ormonde Drive and Columbine Avenue. Johannesburg Water notice mentioned low levels at Mondeor Reservoir.',
    streets: 'Ormonde Drive|Columbine Avenue',
    infrastructure: 'Mondeor Reservoir',
    supply_issue: 1,
    source_type: 'official_mention',
  },
  {
    suburb: 'Winchester Hills',
    ward: '54/55',
    daysAgo: 0,
    hour: 7,
    minute: 25,
    body: 'No water since 22:00 last night along Ormonde Drive and Columbine Avenue. Johannesburg Water notice mentioned low levels at Mondeor Reservoir.',
    streets: 'Ormonde Drive|Columbine Avenue',
    infrastructure: 'Mondeor Reservoir',
    supply_issue: 1,
    source_type: 'official_mention',
  },
  {
    suburb: 'Turffontein',
    ward: '55',
    daysAgo: 0,
    hour: 8,
    minute: 10,
    body: 'Very low pressure on Tramway Street and Hay Street, upper floors have no flow at all this morning.',
    streets: 'Tramway Street|Hay Street',
    infrastructure: '',
    supply_issue: 1,
    source_type: 'other',
  },
  {
    suburb: 'Robertsham',
    ward: '55',
    daysAgo: 1,
    hour: 18,
    minute: 40,
    body: 'Burst pipe reported near Rifle Range Road and Harry Street. Councillor shared that a Johannesburg Water repair team has been logged.',
    streets: 'Rifle Range Road|Harry Street',
    infrastructure: '',
    supply_issue: 1,
    source_type: 'official_mention',
  },
  {
    suburb: 'Crown Gardens',
    ward: '54',
    daysAgo: 1,
    hour: 15,
    minute: 12,
    body: 'Water pressure dropped sharply near Crown Gardens Water Tower around 14:30. Taps sputtering along Mourne Avenue.',
    streets: 'Mourne Avenue',
    infrastructure: 'Crown Gardens Water Tower',
    supply_issue: 1,
    source_type: 'other',
  },
  {
    suburb: 'Suideroord',
    ward: '54',
    daysAgo: 2,
    hour: 9,
    minute: 5,
    body: 'Tap water back on along Michelle Avenue, still slightly cloudy so letting it run briefly.',
    streets: 'Michelle Avenue',
    infrastructure: '',
    supply_issue: 1,
    source_type: 'other',
  },
  {
    suburb: 'West Turffontein',
    ward: '55',
    daysAgo: 2,
    hour: 11,
    minute: 20,
    body: 'Leak on the pavement at Port Road corner Ferreira Street has been running since early morning.',
    streets: 'Port Road|Ferreira Street',
    infrastructure: '',
    supply_issue: 1,
    source_type: 'other',
  },
  {
    suburb: 'Winchester Hills',
    ward: '54/55',
    daysAgo: 3,
    hour: 19,
    minute: 45,
    body: 'Johannesburg Water update: Mondeor Reservoir outlet throttled overnight to recover storage levels after high demand.',
    streets: '',
    infrastructure: 'Mondeor Reservoir',
    supply_issue: 1,
    source_type: 'official_mention',
  },
  {
    suburb: 'Mondeor',
    ward: '54',
    daysAgo: 3,
    hour: 19,
    minute: 45,
    body: 'Johannesburg Water update: Mondeor Reservoir outlet throttled overnight to recover storage levels after high demand.',
    streets: '',
    infrastructure: 'Mondeor Reservoir',
    supply_issue: 1,
    source_type: 'official_mention',
  },
  {
    suburb: 'Kibler Park',
    ward: '54',
    daysAgo: 4,
    hour: 6,
    minute: 50,
    body: 'Complete outage in high-lying sections off Peggy Vera Road. Neighbours checked and no supply since 05:00.',
    streets: 'Peggy Vera Road',
    infrastructure: 'Kibler Park Reservoir',
    supply_issue: 1,
    source_type: 'other',
  },
  {
    suburb: 'Forest Hill',
    ward: '55',
    daysAgo: 5,
    hour: 14,
    minute: 15,
    body: 'Water off near Forest Street and Carter Road. Looking for updates on whether Southdale Tower is affected.',
    streets: 'Forest Street|Carter Road',
    infrastructure: 'Southdale Tower',
    supply_issue: 1,
    source_type: 'other',
  },
  {
    suburb: 'Ormonde',
    ward: '54',
    daysAgo: 5,
    hour: 17,
    minute: 30,
    body: 'Power tripped briefly near Nasrec Road; water pressure returned to normal shortly after.',
    streets: 'Nasrec Road',
    infrastructure: '',
    supply_issue: 1,
    source_type: 'other',
  },
  {
    suburb: 'Ridgeway',
    ward: '54',
    daysAgo: 6,
    hour: 12,
    minute: 10,
    body: 'Roadworks crew clearing stormwater drain on Xavier Street, no impact on water supply here.',
    streets: 'Xavier Street',
    infrastructure: '',
    supply_issue: 0,
    source_type: 'other',
  },
  {
    suburb: 'Mondeor',
    ward: '54',
    daysAgo: 8,
    hour: 8,
    minute: 30,
    body: 'Low pressure on Columbine Avenue and Bellefield Avenue. Mondeor Reservoir level reported at 32% in JW morning briefing.',
    streets: 'Columbine Avenue|Bellefield Avenue',
    infrastructure: 'Mondeor Reservoir',
    supply_issue: 1,
    source_type: 'official_mention',
  },
  {
    suburb: 'Turffontein',
    ward: '55',
    daysAgo: 9,
    hour: 16,
    minute: 5,
    body: 'Planned maintenance notice from Johannesburg Water for Southdale Tower zone affecting Turffontein and Bellavista.',
    streets: '',
    infrastructure: 'Southdale Tower',
    supply_issue: 1,
    source_type: 'official_mention',
  },
  {
    suburb: 'Bellavista',
    ward: '55',
    daysAgo: 9,
    hour: 16,
    minute: 5,
    body: 'Planned maintenance notice from Johannesburg Water for Southdale Tower zone affecting Turffontein and Bellavista.',
    streets: '',
    infrastructure: 'Southdale Tower',
    supply_issue: 1,
    source_type: 'official_mention',
  },
  {
    suburb: 'Xavier Reef',
    ward: '54/55',
    daysAgo: 10,
    hour: 10,
    minute: 18,
    body: 'No water along Xavier Street near the reef. Aeroton Pump Station pressure mentioned as low.',
    streets: 'Xavier Street',
    infrastructure: 'Aeroton Pump Station',
    supply_issue: 1,
    source_type: 'other',
  },
  {
    suburb: 'Winchester Hills',
    ward: '54/55',
    daysAgo: 11,
    hour: 20,
    minute: 12,
    body: 'Trickle only on Swartgoud Street. Neighbours filling buckets ahead of overnight throttling.',
    streets: 'Swartgoud Street',
    infrastructure: 'Mondeor Reservoir',
    supply_issue: 1,
    source_type: 'other',
  },
  {
    suburb: 'Robertsham',
    ward: '55',
    daysAgo: 13,
    hour: 7,
    minute: 55,
    body: 'Burst main on Rifle Range Road near Jasper Street. Water flowing down the kerb, reference number logged with JW.',
    streets: 'Rifle Range Road|Jasper Street',
    infrastructure: '',
    supply_issue: 1,
    source_type: 'official_mention',
  },
  {
    suburb: 'Crown Gardens',
    ward: '54',
    daysAgo: 15,
    hour: 9,
    minute: 40,
    body: 'Crown Gardens Water Tower zone experiencing intermittent supply along Ulundi Road since yesterday evening.',
    streets: 'Ulundi Road',
    infrastructure: 'Crown Gardens Water Tower',
    supply_issue: 1,
    source_type: 'other',
  },
  {
    suburb: 'Mondeor',
    ward: '54',
    daysAgo: 16,
    hour: 13,
    minute: 22,
    body: 'Water tanker stationed near Mondeor Recreation Centre on Daylesford Road, shared by the ward councillor.',
    streets: 'Daylesford Road',
    infrastructure: 'Mondeor Reservoir',
    supply_issue: 1,
    source_type: 'official_mention',
  },
  {
    suburb: 'Turffontein',
    ward: '55',
    daysAgo: 17,
    hour: 18,
    minute: 5,
    body: 'No water on Turf Club Street and Bertha Street from 16:00. Air in the pipes.',
    streets: 'Turf Club Street|Bertha Street',
    infrastructure: '',
    supply_issue: 1,
    source_type: 'other',
  },
  {
    suburb: 'Kenilworth',
    ward: '55',
    daysAgo: 19,
    hour: 11,
    minute: 45,
    body: 'Low pressure on Main Street near Kenilworth Centre, toilets taking long to refill.',
    streets: 'Main Street',
    infrastructure: 'Southdale Tower',
    supply_issue: 1,
    source_type: 'other',
  },
  {
    suburb: 'Winchester Hills',
    ward: '54/55',
    daysAgo: 22,
    hour: 8,
    minute: 15,
    body: 'Supply restored on Swartgoud Street and Kliprivier Drive after overnight valve adjustment at Mondeor Reservoir.',
    streets: 'Swartgoud Street|Kliprivier Drive',
    infrastructure: 'Mondeor Reservoir',
    supply_issue: 1,
    source_type: 'official_mention',
  },
  {
    suburb: 'Mondeor',
    ward: '54',
    daysAgo: 23,
    hour: 15,
    minute: 40,
    body: 'Water pressure dropping again along Kliprivier Drive near Columbine Avenue.',
    streets: 'Kliprivier Drive|Columbine Avenue',
    infrastructure: 'Mondeor Reservoir',
    supply_issue: 1,
    source_type: 'other',
  },
  {
    suburb: 'Robertsham',
    ward: '55',
    daysAgo: 24,
    hour: 10,
    minute: 10,
    body: 'No supply on Kimberley Road and Rifle Range Road while repairs continue.',
    streets: 'Kimberley Road|Rifle Range Road',
    infrastructure: '',
    supply_issue: 1,
    source_type: 'other',
  },
  {
    suburb: 'Turffontein',
    ward: '55',
    daysAgo: 25,
    hour: 19,
    minute: 0,
    body: 'Southdale Tower maintenance completed and supply gradually returning to Hay Street.',
    streets: 'Hay Street',
    infrastructure: 'Southdale Tower',
    supply_issue: 1,
    source_type: 'official_mention',
  },
  {
    suburb: 'Booysens',
    ward: '54',
    daysAgo: 27,
    hour: 14,
    minute: 50,
    body: 'Streetlight outage on Booysens Road reported to City Power.',
    streets: 'Booysens Road',
    infrastructure: '',
    supply_issue: 0,
    source_type: 'official_mention',
  },
  {
    suburb: 'Suideroord',
    ward: '54',
    daysAgo: 35,
    hour: 9,
    minute: 15,
    body: 'Valve leak on Kliprivier Drive near Suideroord shopping centre repaired by Johannesburg Water.',
    streets: 'Kliprivier Drive',
    infrastructure: 'Mondeor Reservoir',
    supply_issue: 1,
    source_type: 'official_mention',
  },
  {
    suburb: 'Robertsham',
    ward: '55',
    daysAgo: 42,
    hour: 16,
    minute: 30,
    body: 'Temporary low pressure across Robertsham and Chrisville due to Aeroton Pump Station maintenance.',
    streets: 'Rifle Range Road',
    infrastructure: 'Aeroton Pump Station',
    supply_issue: 1,
    source_type: 'official_mention',
  },
  {
    suburb: 'Chrisville',
    ward: '55',
    daysAgo: 42,
    hour: 16,
    minute: 30,
    body: 'Temporary low pressure across Robertsham and Chrisville due to Aeroton Pump Station maintenance.',
    streets: 'Rifle Range Road',
    infrastructure: 'Aeroton Pump Station',
    supply_issue: 1,
    source_type: 'official_mention',
  },
];

const SAMPLE_RUNS_DEFS: Array<{
  suburb: string;
  ward: string;
  health: 'HEALTHY' | 'DEGRADED' | 'CRITICAL' | 'UNKNOWN';
  current_reports: number | '';
}> = [
  { suburb: 'Mondeor', ward: '54', health: 'CRITICAL', current_reports: 14 },
  { suburb: 'Suideroord', ward: '54', health: 'HEALTHY', current_reports: 1 },
  { suburb: 'Winchester Hills', ward: '54/55', health: 'DEGRADED', current_reports: 7 },
  { suburb: 'Crown Gardens', ward: '54', health: 'DEGRADED', current_reports: 5 },
  { suburb: 'Ridgeway', ward: '54', health: 'HEALTHY', current_reports: 0 },
  { suburb: 'Ormonde', ward: '54', health: 'HEALTHY', current_reports: 1 },
  { suburb: 'Evans Park', ward: '54', health: 'HEALTHY', current_reports: 0 },
  { suburb: 'Booysens Reserve', ward: '54', health: 'UNKNOWN', current_reports: '' },
  { suburb: 'Booysens', ward: '54', health: 'HEALTHY', current_reports: 0 },
  { suburb: 'Theta', ward: '54', health: 'UNKNOWN', current_reports: '' },
  { suburb: 'Xavier Reef', ward: '54/55', health: 'HEALTHY', current_reports: 1 },
  { suburb: 'Kibler Park', ward: '54', health: 'DEGRADED', current_reports: 4 },
  { suburb: 'Robertsham', ward: '55', health: 'DEGRADED', current_reports: 6 },
  { suburb: 'Chrisville', ward: '55', health: 'HEALTHY', current_reports: 1 },
  { suburb: 'Haddon', ward: '55', health: 'HEALTHY', current_reports: 0 },
  { suburb: 'Lindberg Park', ward: '55', health: 'HEALTHY', current_reports: 0 },
  { suburb: 'Gillview', ward: '55', health: 'HEALTHY', current_reports: 0 },
  { suburb: 'Turf Club', ward: '55', health: 'HEALTHY', current_reports: 1 },
  { suburb: 'Turffontein', ward: '55', health: 'CRITICAL', current_reports: 11 },
  { suburb: 'West Turffontein', ward: '55', health: 'DEGRADED', current_reports: 4 },
  { suburb: 'Forest Hill', ward: '55', health: 'HEALTHY', current_reports: 2 },
  { suburb: 'Bellavista', ward: '55', health: 'HEALTHY', current_reports: 1 },
  { suburb: 'Kenilworth', ward: '55', health: 'HEALTHY', current_reports: 1 },
  { suburb: 'Towerby', ward: '55', health: 'UNKNOWN', current_reports: '' },
];

export function getSampleCsvStrings(): { notesCsv: string; runsCsv: string } {
  const notesHeader = [
    'suburb',
    'ward',
    'created',
    'last_active',
    'body',
    'streets',
    'infrastructure',
    'supply_issue',
    'source_type',
  ].join(',');

  const noteLines = SAMPLE_NOTE_DEFS.map((n) => {
    const created = jhbIsoDaysAgo(n.daysAgo, n.hour, n.minute);
    const lastActive = jhbIsoDaysAgo(n.daysAgo, Math.min(23, n.hour + 2), n.minute);
    return [
      n.suburb,
      n.ward,
      created,
      lastActive,
      n.body,
      n.streets,
      n.infrastructure,
      n.supply_issue,
      n.source_type,
    ]
      .map(csvEscape)
      .join(',');
  });

  const runsHeader = ['suburb', 'ward', 'fetched_at', 'health', 'current_reports'].join(',');
  const olderFetchedAt = utcIsoHoursAgo(26);
  const latestFetchedAt = utcIsoHoursAgo(2);

  const runLines: string[] = [];
  // Include an older run row + latest run row per suburb to validate "use latest row per suburb"
  for (const r of SAMPLE_RUNS_DEFS) {
    runLines.push([r.suburb, r.ward, olderFetchedAt, 'HEALTHY', 0].map(csvEscape).join(','));
  }
  for (const r of SAMPLE_RUNS_DEFS) {
    runLines.push(
      [r.suburb, r.ward, latestFetchedAt, r.health, r.current_reports].map(csvEscape).join(',')
    );
  }

  return {
    notesCsv: [notesHeader, ...noteLines].join('\n'),
    runsCsv: [runsHeader, ...runLines].join('\n'),
  };
}
