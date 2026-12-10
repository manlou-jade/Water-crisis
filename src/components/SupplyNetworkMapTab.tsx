import { useEffect, useMemo, useRef, useState, type PointerEvent, type WheelEvent } from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Checkbox from '@mui/material/Checkbox';
import Divider from '@mui/material/Divider';
import FormControl from '@mui/material/FormControl';
import FormControlLabel from '@mui/material/FormControlLabel';
import Grid from '@mui/material/Grid';
import IconButton from '@mui/material/IconButton';
import InputAdornment from '@mui/material/InputAdornment';
import Link from '@mui/material/Link';
import ListSubheader from '@mui/material/ListSubheader';
import MenuItem from '@mui/material/MenuItem';
import Select from '@mui/material/Select';
import Table from '@mui/material/Table';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableContainer from '@mui/material/TableContainer';
import TableHead from '@mui/material/TableHead';
import TableRow from '@mui/material/TableRow';
import TextField from '@mui/material/TextField';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import Typography from '@mui/material/Typography';
import AddRounded from '@mui/icons-material/AddRounded';
import ArrowBackRounded from '@mui/icons-material/ArrowBackRounded';
import CenterFocusStrongOutlined from '@mui/icons-material/CenterFocusStrongOutlined';
import CloseRounded from '@mui/icons-material/CloseRounded';
import OpenInNewRounded from '@mui/icons-material/OpenInNewRounded';
import RemoveRounded from '@mui/icons-material/RemoveRounded';
import SearchRounded from '@mui/icons-material/SearchRounded';
import {
  BUNDLED_SUPPLY_CSV,
  getSuburbInfrastructureNames,
  INFRASTRUCTURE_ASSETS,
  INFRASTRUCTURE_BY_NAME,
  JW_SOURCES,
  parseSupplyCsv,
  SUPPLY_CSV_PUBLIC_PATH,
  type InfrastructureAsset,
  type InfrastructureType,
  type LabelAnchor,
  type SuburbSupplyRecord,
  type SupplyAssetLink,
} from '../data/supplyNetworkData';
import type { WardFilter } from '../types/water';

interface SupplyNetworkMapTabProps {
  onInspectSuburbOverview?: (suburb: string) => void;
}

type Selection =
  | { kind: 'suburb'; name: string }
  | { kind: 'asset'; name: string }
  | null;

type HoverTarget =
  | { kind: 'suburb'; record: SuburbSupplyRecord }
  | { kind: 'asset'; asset: InfrastructureAsset }
  | null;

const MAP_WIDTH = 1000;
const MAP_HEIGHT = 640;

const INFRA_META: Record<
  InfrastructureType,
  {
    label: string;
    pluralLabel: string;
    shortCode: string;
    color: string;
    iconTextColor: string;
    labelColor: string;
    lineColor: string;
    bg: string;
  }
> = {
  reservoir: {
    label: 'JW Reservoir',
    pluralLabel: 'JW Reservoirs',
    shortCode: 'R',
    color: '#FF1E2D',
    iconTextColor: '#FFFFFF',
    labelColor: '#C81020',
    lineColor: '#FF1E2D',
    bg: '#FFE4E6',
  },
  tower: {
    label: 'JW Tower',
    pluralLabel: 'JW Towers',
    shortCode: 'T',
    color: '#FACC15',
    iconTextColor: '#111827',
    labelColor: '#92400E',
    lineColor: '#EAB308',
    bg: '#FEF9C3',
  },
  direct_feed: {
    label: 'JW Direct Feed',
    pluralLabel: 'JW Direct Feeds',
    shortCode: 'D',
    color: '#111827',
    iconTextColor: '#FFFFFF',
    labelColor: '#111827',
    lineColor: '#111827',
    bg: '#F1F5F9',
  },
};

const WARD_54_COLOR = '#007BFF';
const WARD_55_COLOR = '#16C653';
const BOTH_WARDS_COLOR = '#7C3AED';

function getWardPinColor(wards: Array<'54' | '55'>): string {
  if (wards.length > 1) return BOTH_WARDS_COLOR;
  return wards[0] === '54' ? WARD_54_COLOR : WARD_55_COLOR;
}

function getLabelOffset(anchor: LabelAnchor, radius: number): {
  dx: number;
  dy: number;
  textAnchor: 'start' | 'middle' | 'end';
} {
  switch (anchor) {
    case 'top':
      return { dx: 0, dy: -(radius + 8), textAnchor: 'middle' };
    case 'bottom':
      return { dx: 0, dy: radius + 15, textAnchor: 'middle' };
    case 'left':
      return { dx: -(radius + 8), dy: 4, textAnchor: 'end' };
    case 'right':
      return { dx: radius + 8, dy: 4, textAnchor: 'start' };
  }
}

function buildCurvedPath(x1: number, y1: number, x2: number, y2: number, index: number): string {
  const mx = (x1 + x2) / 2;
  const my = (y1 + y2) / 2;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const curveSign = index % 2 === 0 ? 1 : -1;
  const offset = Math.min(34, len * 0.14) * curveSign;
  const cx = mx - (dy / len) * offset;
  const cy = my + (dx / len) * offset;
  return `M ${x1} ${y1} Q ${cx.toFixed(1)} ${cy.toFixed(1)} ${x2} ${y2}`;
}

function shortenAssetLabel(name: string): string {
  return name
    .replace(' Reservoir', ' Res.')
    .replace(' Direct Feed (RW1284)', ' (RW1284)')
    .replace(' Direct (RW1113)', ' (RW1113)');
}

export function SupplyNetworkMapTab({
  onInspectSuburbOverview,
}: SupplyNetworkMapTabProps) {
  const [supplyRecords, setSupplyRecords] = useState<SuburbSupplyRecord[]>(() =>
    parseSupplyCsv(BUNDLED_SUPPLY_CSV)
  );
  const [wardFilter, setWardFilter] = useState<WardFilter>('all');
  const [systemFilter, setSystemFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [visibleLayers, setVisibleLayers] = useState<Record<InfrastructureType, boolean>>({
    reservoir: true,
    tower: true,
    direct_feed: true,
  });
  const [showSupplyLines, setShowSupplyLines] = useState<boolean>(true);
  const [selection, setSelection] = useState<Selection>(null);
  const [hoverTarget, setHoverTarget] = useState<HoverTarget>(null);
  const [directoryTab, setDirectoryTab] = useState<'suburbs' | 'systems'>('suburbs');

  const [zoom, setZoom] = useState<number>(1);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const dragStateRef = useRef<{
    dragging: boolean;
    moved: boolean;
    startX: number;
    startY: number;
    origPanX: number;
    origPanY: number;
  }>({ dragging: false, moved: false, startX: 0, startY: 0, origPanX: 0, origPanY: 0 });
  const svgRef = useRef<SVGSVGElement | null>(null);

  useEffect(() => {
    let active = true;
    fetch(SUPPLY_CSV_PUBLIC_PATH, { cache: 'no-store' })
      .then((res) => (res.ok ? res.text() : null))
      .then((csvText) => {
        if (!active || !csvText) return;
        const parsed = parseSupplyCsv(csvText);
        if (parsed.length > 0) {
          setSupplyRecords(parsed);
        }
      })
      .catch(() => {
        // Bundled CSV fallback is already loaded
      });
    return () => {
      active = false;
    };
  }, []);

  const filteredSuburbs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return supplyRecords.filter((rec) => {
      if (wardFilter !== 'all' && !rec.wards.includes(wardFilter)) return false;
      const infraNames = getSuburbInfrastructureNames(rec);
      if (systemFilter !== 'all') {
        const assetObj = INFRASTRUCTURE_BY_NAME[systemFilter];
        const matchesDirect = infraNames.includes(systemFilter);
        const matchesUpstream =
          assetObj?.feedsAssetName && infraNames.includes(assetObj.feedsAssetName);
        if (!matchesDirect && !matchesUpstream) return false;
      }
      if (q) {
        const hay = [
          rec.suburb,
          rec.wardLabel,
          rec.reservoirsRaw,
          rec.towersRaw,
          rec.directFeedsRaw,
          ...rec.notes,
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [supplyRecords, wardFilter, systemFilter, searchQuery]);

  const filteredSuburbSet = useMemo(
    () => new Set(filteredSuburbs.map((r) => r.suburb)),
    [filteredSuburbs]
  );

  const suburbsByAsset = useMemo(() => {
    const map = new Map<string, Array<{ record: SuburbSupplyRecord; detail?: string }>>();
    for (const asset of INFRASTRUCTURE_ASSETS) {
      map.set(asset.name, []);
    }
    for (const rec of supplyRecords) {
      for (const link of [...rec.reservoirs, ...rec.towers, ...rec.directFeeds]) {
        const list = map.get(link.assetName) ?? [];
        list.push({ record: rec, detail: link.detail });
        map.set(link.assetName, list);
      }
    }
    return map;
  }, [supplyRecords]);

  const filteredAssets = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return INFRASTRUCTURE_ASSETS.filter((asset) => {
      if (!visibleLayers[asset.type]) return false;
      if (systemFilter !== 'all' && asset.name !== systemFilter) {
        const selectedSys = INFRASTRUCTURE_BY_NAME[systemFilter];
        const isUpstreamTarget = selectedSys?.feedsAssetName === asset.name;
        if (!isUpstreamTarget) return false;
      }
      const connectedEntries = suburbsByAsset.get(asset.name) ?? [];
      const servedInWard =
        Boolean(asset.feedsAssetName) ||
        connectedEntries.some(({ record }) =>
          wardFilter === 'all' ? true : record.wards.includes(wardFilter)
        );
      if (!servedInWard) return false;
      if (q) {
        const connectedSuburbs = connectedEntries.map((e) => e.record.suburb);
        const hay = [
          asset.name,
          INFRA_META[asset.type].label,
          asset.feedsAssetName ?? '',
          ...connectedSuburbs,
        ]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [visibleLayers, systemFilter, suburbsByAsset, wardFilter, searchQuery]);

  const selectedSuburbRecord = useMemo(() => {
    if (selection?.kind !== 'suburb') return null;
    return supplyRecords.find((r) => r.suburb === selection.name) ?? null;
  }, [selection, supplyRecords]);

  const selectedAssetRecord = useMemo(() => {
    if (selection?.kind !== 'asset') return null;
    return INFRASTRUCTURE_BY_NAME[selection.name] ?? null;
  }, [selection]);

  const activeFocusSuburb = useMemo(() => {
    if (hoverTarget?.kind === 'suburb') return hoverTarget.record;
    return selectedSuburbRecord;
  }, [hoverTarget, selectedSuburbRecord]);

  const activeFocusAsset = useMemo(() => {
    if (hoverTarget?.kind === 'asset') return hoverTarget.asset;
    if (hoverTarget?.kind === 'suburb') return null;
    if (selectedAssetRecord) return selectedAssetRecord;
    if (systemFilter !== 'all') return INFRASTRUCTURE_BY_NAME[systemFilter] ?? null;
    return null;
  }, [hoverTarget, selectedAssetRecord, systemFilter]);

  const { highlightedSuburbs, highlightedAssets, connectionLinks } = useMemo(() => {
    const hSuburbs = new Set<string>();
    const hAssets = new Set<string>();
    const links: Array<{
      id: string;
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      color: string;
      dashed: boolean;
    }> = [];

    if (activeFocusSuburb) {
      hSuburbs.add(activeFocusSuburb.suburb);
      const infraNames = getSuburbInfrastructureNames(activeFocusSuburb);
      for (const name of infraNames) {
        const asset = INFRASTRUCTURE_BY_NAME[name];
        if (!asset || !visibleLayers[asset.type]) continue;
        hAssets.add(name);
        links.push({
          id: `${asset.id}->${activeFocusSuburb.suburb}`,
          x1: asset.x,
          y1: asset.y,
          x2: activeFocusSuburb.x,
          y2: activeFocusSuburb.y,
          color: INFRA_META[asset.type].lineColor,
          dashed: asset.type === 'direct_feed',
        });

        // If served by Alan Manor Reservoir, also highlight upstream Eagle Nest Reservoir feed
        if (name === 'Alan Manor Reservoir' && visibleLayers.reservoir) {
          const eagleNest = INFRASTRUCTURE_BY_NAME['Eagle Nest Reservoir'];
          if (eagleNest) {
            hAssets.add(eagleNest.name);
            links.push({
              id: `${eagleNest.id}->${asset.id}`,
              x1: eagleNest.x,
              y1: eagleNest.y,
              x2: asset.x,
              y2: asset.y,
              color: INFRA_META.reservoir.lineColor,
              dashed: true,
            });
          }
        }
      }

      // If Crown Gardens (fed via Crown Gardens Tower from Crown Gardens Reservoir), show upstream reservoir->tower link
      if (
        activeFocusSuburb.suburb === 'Crown Gardens' &&
        visibleLayers.reservoir &&
        visibleLayers.tower
      ) {
        const cgRes = INFRASTRUCTURE_BY_NAME['Crown Gardens Reservoir'];
        const cgTwr = INFRASTRUCTURE_BY_NAME['Crown Gardens Tower'];
        if (cgRes && cgTwr) {
          hAssets.add(cgRes.name);
          links.push({
            id: `${cgRes.id}->${cgTwr.id}`,
            x1: cgRes.x,
            y1: cgRes.y,
            x2: cgTwr.x,
            y2: cgTwr.y,
            color: INFRA_META.reservoir.lineColor,
            dashed: true,
          });
        }
      }
    } else if (activeFocusAsset) {
      hAssets.add(activeFocusAsset.name);
      if (activeFocusAsset.feedsAssetName) {
        const downstream = INFRASTRUCTURE_BY_NAME[activeFocusAsset.feedsAssetName];
        if (downstream && visibleLayers[downstream.type]) {
          hAssets.add(downstream.name);
          links.push({
            id: `${activeFocusAsset.id}->${downstream.id}`,
            x1: activeFocusAsset.x,
            y1: activeFocusAsset.y,
            x2: downstream.x,
            y2: downstream.y,
            color: INFRA_META[activeFocusAsset.type].lineColor,
            dashed: true,
          });
          for (const { record } of suburbsByAsset.get(downstream.name) ?? []) {
            if (!filteredSuburbSet.has(record.suburb)) continue;
            hSuburbs.add(record.suburb);
            links.push({
              id: `${downstream.id}->${record.suburb}`,
              x1: downstream.x,
              y1: downstream.y,
              x2: record.x,
              y2: record.y,
              color: INFRA_META[downstream.type].lineColor,
              dashed: false,
            });
          }
        }
      } else {
        for (const { record } of suburbsByAsset.get(activeFocusAsset.name) ?? []) {
          if (!filteredSuburbSet.has(record.suburb)) continue;
          hSuburbs.add(record.suburb);
          links.push({
            id: `${activeFocusAsset.id}->${record.suburb}`,
            x1: activeFocusAsset.x,
            y1: activeFocusAsset.y,
            x2: record.x,
            y2: record.y,
            color: INFRA_META[activeFocusAsset.type].lineColor,
            dashed: activeFocusAsset.type === 'direct_feed',
          });
        }
      }
    }

    return { highlightedSuburbs: hSuburbs, highlightedAssets: hAssets, connectionLinks: links };
  }, [activeFocusSuburb, activeFocusAsset, visibleLayers, suburbsByAsset, filteredSuburbSet]);

  const hasFocus = highlightedSuburbs.size > 0 || highlightedAssets.size > 0;

  const focusViewOnPoint = (x: number, y: number, nextZoom = 1.45) => {
    const clampedZoom = Math.min(2.4, Math.max(1, nextZoom));
    setZoom(clampedZoom);
    setPan({
      x: MAP_WIDTH / 2 - x * clampedZoom,
      y: MAP_HEIGHT / 2 - y * clampedZoom,
    });
  };

  const resetMapView = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  const handleZoomStep = (delta: number) => {
    setZoom((prev) => {
      const next = Number(Math.min(2.4, Math.max(1, prev + delta)).toFixed(2));
      if (next === 1) {
        setPan({ x: 0, y: 0 });
      } else {
        const ratio = next / prev;
        setPan((p) => ({
          x: MAP_WIDTH / 2 - (MAP_WIDTH / 2 - p.x) * ratio,
          y: MAP_HEIGHT / 2 - (MAP_HEIGHT / 2 - p.y) * ratio,
        }));
      }
      return next;
    });
  };

  const handleWheel = (e: WheelEvent<SVGSVGElement>) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.2 : -0.2;
    handleZoomStep(delta);
  };

  const handlePointerDown = (e: PointerEvent<SVGSVGElement>) => {
    if ((e.target as HTMLElement).closest('[data-map-node="true"]')) return;
    dragStateRef.current = {
      dragging: true,
      moved: false,
      startX: e.clientX,
      startY: e.clientY,
      origPanX: pan.x,
      origPanY: pan.y,
    };
  };

  const handlePointerMove = (e: PointerEvent<SVGSVGElement>) => {
    if (!dragStateRef.current.dragging || !svgRef.current) return;
    const rect = svgRef.current.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const scaleX = MAP_WIDTH / rect.width;
    const scaleY = MAP_HEIGHT / rect.height;
    const dx = (e.clientX - dragStateRef.current.startX) * scaleX;
    const dy = (e.clientY - dragStateRef.current.startY) * scaleY;
    if (Math.abs(dx) > 3 || Math.abs(dy) > 3) {
      dragStateRef.current.moved = true;
    }
    const maxPanX = (MAP_WIDTH * (zoom - 1)) / 2 + 120;
    const maxPanY = (MAP_HEIGHT * (zoom - 1)) / 2 + 90;
    setPan({
      x: Math.max(-maxPanX, Math.min(maxPanX, dragStateRef.current.origPanX + dx)),
      y: Math.max(-maxPanY, Math.min(maxPanY, dragStateRef.current.origPanY + dy)),
    });
  };

  const handlePointerUp = () => {
    dragStateRef.current.dragging = false;
  };

  const handleSelectSuburb = (suburbName: string, shouldPan = true) => {
    const rec = supplyRecords.find((r) => r.suburb === suburbName);
    setSelection({ kind: 'suburb', name: suburbName });
    if (shouldPan && rec && zoom > 1) {
      focusViewOnPoint(rec.x, rec.y, zoom);
    }
  };

  const handleSelectAsset = (assetName: string, shouldPan = true) => {
    const asset = INFRASTRUCTURE_BY_NAME[assetName];
    setSelection({ kind: 'asset', name: assetName });
    if (shouldPan && asset && zoom > 1) {
      focusViewOnPoint(asset.x, asset.y, zoom);
    }
  };

  const renderAssetButtons = (
    links: SupplyAssetLink[],
    rawFallback: string,
    type: InfrastructureType
  ) => {
    const meta = INFRA_META[type];
    if (links.length === 0) {
      return (
        <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block' }}>
          {rawFallback}
        </Typography>
      );
    }

    return (
      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.75 }}>
        {links.map((link) => {
          const servedCount = (suburbsByAsset.get(link.assetName) ?? []).length;
          return (
            <Box
              key={`${link.assetName}-${link.detail ?? ''}`}
              component="button"
              type="button"
              onClick={() => handleSelectAsset(link.assetName)}
              sx={{
                width: '100%',
                textAlign: 'left',
                px: 1.5,
                py: 1,
                borderRadius: 2,
                border: '2px solid #0F0F14',
                boxShadow: '2px 2px 0px #0F0F14',
                bgcolor: '#FFFFFF',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'flex-start',
                justifyContent: 'space-between',
                gap: 1,
                transition: 'transform 120ms ease, box-shadow 120ms ease, background-color 120ms ease',
                '&:hover': {
                  bgcolor: meta.bg,
                  transform: 'translate(-1px, -1px)',
                  boxShadow: '3px 3px 0px #0F0F14',
                },
              }}
            >
              <Box sx={{ display: 'flex', alignItems: 'flex-start', gap: 1, minWidth: 0 }}>
                <Box
                  component="span"
                  sx={{
                    width: 22,
                    height: 22,
                    mt: 0.15,
                    borderRadius: 1,
                    bgcolor: meta.color,
                    color: meta.iconTextColor,
                    fontFamily: '"JetBrains Mono", monospace',
                    fontSize: '0.7rem',
                    fontWeight: 700,
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  {meta.shortCode}
                </Box>
                <Box sx={{ minWidth: 0 }}>
                  <Typography variant="body2" sx={{ fontWeight: 600, color: 'text.primary' }}>
                    {link.assetName}
                  </Typography>
                  {link.detail && (
                    <Typography
                      variant="caption"
                      sx={{ color: 'text.secondary', display: 'block', lineHeight: 1.35 }}
                    >
                      {link.detail}
                    </Typography>
                  )}
                </Box>
              </Box>
              <Typography
                variant="caption"
                sx={{
                  color: 'text.secondary',
                  flexShrink: 0,
                  fontVariantNumeric: 'tabular-nums',
                  mt: 0.2,
                }}
              >
                {servedCount} suburbs
              </Typography>
            </Box>
          );
        })}
      </Box>
    );
  };

  const assetsByType: Record<InfrastructureType, InfrastructureAsset[]> = useMemo(
    () => ({
      reservoir: INFRASTRUCTURE_ASSETS.filter((a) => a.type === 'reservoir'),
      tower: INFRASTRUCTURE_ASSETS.filter((a) => a.type === 'tower'),
      direct_feed: INFRASTRUCTURE_ASSETS.filter((a) => a.type === 'direct_feed'),
    }),
    []
  );

  return (
    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
      <Box
        sx={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'flex-end',
          justifyContent: 'space-between',
          gap: 2,
        }}
      >
        <Box>
          <Typography
            variant="h2"
            sx={{ fontSize: { xs: '1.25rem', sm: '1.5rem' }, color: 'text.primary' }}
          >
            Wards 54 &amp; 55 Water Supply Schematic Map
          </Typography>
          <Typography variant="body2" sx={{ color: 'text.secondary', mt: 0.5 }}>
            Verified against Johannesburg Water&apos;s official reservoir, tower, and Rand Water
            direct-feed registers.
          </Typography>
        </Box>
        <Typography
          variant="caption"
          sx={{ color: 'text.secondary', fontVariantNumeric: 'tabular-nums' }}
        >
          {filteredSuburbs.length} of {supplyRecords.length} suburbs shown ·{' '}
          {INFRASTRUCTURE_ASSETS.length} JW supply assets mapped
        </Typography>
      </Box>

      {/* Filter Toolbar */}
      <Card>
        <CardContent sx={{ p: { xs: 2, sm: 2.5 }, '&:last-child': { pb: { xs: 2, sm: 2.5 } } }}>
          <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.75 }}>
            <Box
              sx={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                gap: 1.5,
              }}
            >
              <ToggleButtonGroup
                value={wardFilter}
                exclusive
                size="small"
                onChange={(_, val: WardFilter | null) => {
                  if (val !== null) setWardFilter(val);
                }}
                aria-label="Filter map by ward"
              >
                <ToggleButton value="all" sx={{ minHeight: 38, px: 1.75, whiteSpace: 'nowrap' }}>
                  All wards
                </ToggleButton>
                <ToggleButton value="54" sx={{ minHeight: 38, px: 1.75, whiteSpace: 'nowrap' }}>
                  Ward 54
                </ToggleButton>
                <ToggleButton value="55" sx={{ minHeight: 38, px: 1.75, whiteSpace: 'nowrap' }}>
                  Ward 55
                </ToggleButton>
              </ToggleButtonGroup>

              <FormControl size="small" sx={{ minWidth: 230, flex: '1 1 230px', maxWidth: 340 }}>
                <Select
                  value={systemFilter}
                  onChange={(e) => {
                    const nextVal = e.target.value;
                    setSystemFilter(nextVal);
                    if (nextVal !== 'all') {
                      setSelection({ kind: 'asset', name: nextVal });
                    } else if (selection?.kind === 'asset') {
                      setSelection(null);
                    }
                  }}
                  inputProps={{
                    'aria-label': 'Filter by reservoir, tower, or direct feed',
                  }}
                  sx={{ minHeight: 38, borderRadius: 2.5, fontSize: '0.875rem', fontWeight: 500 }}
                >
                  <MenuItem value="all">All JW supply systems &amp; feeds</MenuItem>
                  <ListSubheader>JW Reservoirs</ListSubheader>
                  {assetsByType.reservoir.map((a) => (
                    <MenuItem key={a.id} value={a.name}>
                      {a.name}
                    </MenuItem>
                  ))}
                  <ListSubheader>JW Towers</ListSubheader>
                  {assetsByType.tower.map((a) => (
                    <MenuItem key={a.id} value={a.name}>
                      {a.name}
                    </MenuItem>
                  ))}
                  <ListSubheader>JW Direct Feeds (RW Connection)</ListSubheader>
                  {assetsByType.direct_feed.map((a) => (
                    <MenuItem key={a.id} value={a.name}>
                      {a.name}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>

              <TextField
                size="small"
                placeholder="Search suburb, extension, or system..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                sx={{ flex: '1 1 220px', maxWidth: 320 }}
                slotProps={{
                  input: {
                    startAdornment: (
                      <InputAdornment position="start">
                        <SearchRounded sx={{ fontSize: 18, color: 'text.secondary' }} />
                      </InputAdornment>
                    ),
                    endAdornment: searchQuery ? (
                      <InputAdornment position="end">
                        <IconButton
                          size="small"
                          aria-label="Clear search"
                          onClick={() => setSearchQuery('')}
                        >
                          <CloseRounded sx={{ fontSize: 16 }} />
                        </IconButton>
                      </InputAdornment>
                    ) : null,
                  },
                }}
              />

              <Button
                variant="outlined"
                color="inherit"
                size="small"
                startIcon={<CenterFocusStrongOutlined sx={{ fontSize: 18 }} />}
                onClick={() => {
                  setSelection(null);
                  setSystemFilter('all');
                  resetMapView();
                }}
                sx={{
                  minHeight: 38,
                  whiteSpace: 'nowrap',
                }}
              >
                Reset view
              </Button>
            </Box>

            <Divider />

            <Box
              sx={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                gap: { xs: 1, sm: 2 },
              }}
            >
              <Typography variant="caption" sx={{ fontWeight: 700, color: 'text.secondary' }}>
                Map layers:
              </Typography>
              {(['reservoir', 'tower', 'direct_feed'] as InfrastructureType[]).map((type) => (
                <FormControlLabel
                  key={type}
                  control={
                    <Checkbox
                      size="small"
                      checked={visibleLayers[type]}
                      onChange={(e) =>
                        setVisibleLayers((prev) => ({ ...prev, [type]: e.target.checked }))
                      }
                    />
                  }
                  label={`${INFRA_META[type].shortCode} · ${INFRA_META[type].pluralLabel}`}
                  sx={{
                    m: 0,
                    '& .MuiFormControlLabel-label': {
                      fontSize: '0.8125rem',
                      fontWeight: 500,
                      color: 'text.primary',
                    },
                  }}
                />
              ))}
              <FormControlLabel
                control={
                  <Checkbox
                    size="small"
                    checked={showSupplyLines}
                    onChange={(e) => setShowSupplyLines(e.target.checked)}
                  />
                }
                label="Show connection lines"
                sx={{
                  m: 0,
                  '& .MuiFormControlLabel-label': {
                    fontSize: '0.8125rem',
                    fontWeight: 500,
                    color: 'text.primary',
                  },
                }}
              />
            </Box>
          </Box>
        </CardContent>
      </Card>

      {/* Schematic Map + Inspector Split */}
      <Grid container spacing={3} sx={{ alignItems: 'stretch' }}>
        <Grid size={{ xs: 12, lg: 8 }}>
          <Card sx={{ height: '100%', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
            <Box
              sx={{
                position: 'relative',
                width: '100%',
                height: { xs: 420, sm: 500, md: 580 },
                bgcolor: '#F3F6FA',
                overflow: 'hidden',
                userSelect: 'none',
              }}
            >
              {/* Zoom Controls */}
              <Box
                sx={{
                  position: 'absolute',
                  top: 12,
                  right: 12,
                  zIndex: 4,
                  display: 'flex',
                  flexDirection: 'column',
                  bgcolor: '#FFFFFF',
                  border: '2px solid #0F0F14',
                  borderRadius: 2,
                  boxShadow: '3px 3px 0px #0F0F14',
                  overflow: 'hidden',
                }}
              >
                <IconButton
                  size="small"
                  aria-label="Zoom in"
                  onClick={() => handleZoomStep(0.3)}
                  disabled={zoom >= 2.4}
                  sx={{ borderRadius: 0 }}
                >
                  <AddRounded fontSize="small" />
                </IconButton>
                <Divider />
                <IconButton
                  size="small"
                  aria-label="Zoom out"
                  onClick={() => handleZoomStep(-0.3)}
                  disabled={zoom <= 1}
                  sx={{ borderRadius: 0 }}
                >
                  <RemoveRounded fontSize="small" />
                </IconButton>
              </Box>

              {/* Compass & Hover Readout */}
              <Box
                sx={{
                  position: 'absolute',
                  top: 12,
                  left: 12,
                  zIndex: 4,
                  px: 1.5,
                  py: 0.75,
                  borderRadius: 2,
                  bgcolor: '#FFFFFF',
                  border: '2px solid #0F0F14',
                  boxShadow: '3px 3px 0px #0F0F14',
                  pointerEvents: 'none',
                }}
              >
                {hoverTarget ? (
                  hoverTarget.kind === 'suburb' ? (
                    <Box>
                      <Typography
                        variant="caption"
                        sx={{ fontWeight: 700, color: 'text.primary', display: 'block' }}
                      >
                        {hoverTarget.record.suburb} · {hoverTarget.record.wardLabel}
                      </Typography>
                      <Typography variant="caption" sx={{ color: 'text.secondary', fontSize: '0.7rem' }}>
                        {hoverTarget.record.reservoirs.length} res ·{' '}
                        {hoverTarget.record.towers.length} tower ·{' '}
                        {hoverTarget.record.directFeeds.length} direct feed
                      </Typography>
                    </Box>
                  ) : (
                    <Box>
                      <Typography
                        variant="caption"
                        sx={{ fontWeight: 700, color: 'text.primary', display: 'block' }}
                      >
                        {hoverTarget.asset.name}
                      </Typography>
                      <Typography
                        variant="caption"
                        sx={{
                          color: INFRA_META[hoverTarget.asset.type].labelColor,
                          fontWeight: 600,
                          fontSize: '0.7rem',
                        }}
                      >
                        {INFRA_META[hoverTarget.asset.type].label}
                        {hoverTarget.asset.feedsAssetName
                          ? ` · Feeds ${hoverTarget.asset.feedsAssetName} upstream`
                          : ` · Feeds ${(suburbsByAsset.get(hoverTarget.asset.name) ?? []).length} suburbs`}
                      </Typography>
                    </Box>
                  )
                ) : (
                  <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 600 }}>
                    N ↑ Johannesburg South · Hover or click any pin
                  </Typography>
                )}
              </Box>

              <svg
                ref={svgRef}
                viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`}
                preserveAspectRatio="xMidYMid meet"
                role="img"
                aria-label="Schematic water supply map of Wards 54 and 55 in Johannesburg South"
                onWheel={handleWheel}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerLeave={handlePointerUp}
                onClick={() => {
                  if (!dragStateRef.current.moved) {
                    setSelection(null);
                  }
                }}
                style={{
                  width: '100%',
                  height: '100%',
                  display: 'block',
                  cursor: zoom > 1 ? 'grab' : 'default',
                  touchAction: 'none',
                }}
              >
                <defs>
                  <pattern id="map-grid" width="40" height="40" patternUnits="userSpaceOnUse">
                    <path
                      d="M 40 0 L 0 0 0 40"
                      fill="none"
                      stroke="rgba(148, 163, 184, 0.14)"
                      strokeWidth="1"
                    />
                  </pattern>
                </defs>

                <g transform={`translate(${pan.x}, ${pan.y}) scale(${zoom})`}>
                  {/* Cartographic Base Grid */}
                  <rect x="0" y="0" width={MAP_WIDTH} height={MAP_HEIGHT} fill="#F3F6FA" />
                  <rect x="0" y="0" width={MAP_WIDTH} height={MAP_HEIGHT} fill="url(#map-grid)" />

                  {/* Ward 54 Territory Region (West / South-West) */}
                  <path
                    d="M 165 95 C 260 70, 445 78, 490 120 C 510 185, 475 265, 515 340 C 575 390, 625 430, 620 495 C 555 565, 435 612, 305 604 C 195 588, 138 492, 160 365 C 165 255, 138 152, 165 95 Z"
                    fill="rgba(0, 123, 255, 0.08)"
                    stroke="rgba(0, 123, 255, 0.35)"
                    strokeWidth="1.5"
                    strokeDasharray="6 4"
                  />

                  {/* Ward 55 Territory Region (East / Central-East) */}
                  <path
                    d="M 495 102 C 625 82, 795 92, 848 165 C 875 248, 860 358, 808 418 C 725 470, 565 480, 468 440 C 445 385, 468 308, 488 228 C 482 162, 476 125, 495 102 Z"
                    fill="rgba(22, 198, 83, 0.08)"
                    stroke="rgba(22, 198, 83, 0.38)"
                    strokeWidth="1.5"
                    strokeDasharray="6 4"
                  />

                  {/* Subtle Road Corridors for Geographic Orientation */}
                  <path
                    d="M 472 25 C 466 130, 448 220, 412 295 C 365 385, 275 450, 175 560"
                    fill="none"
                    stroke="rgba(100, 116, 139, 0.28)"
                    strokeWidth="4"
                    strokeLinecap="round"
                  />
                  <path
                    d="M 85 322 C 250 326, 435 344, 620 412 C 745 455, 845 485, 935 505"
                    fill="none"
                    stroke="rgba(100, 116, 139, 0.26)"
                    strokeWidth="3.5"
                    strokeLinecap="round"
                  />
                  <path
                    d="M 622 60 C 618 175, 598 305, 565 435 C 542 520, 520 575, 498 625"
                    fill="none"
                    stroke="rgba(100, 116, 139, 0.2)"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                  />

                  <text
                    x="198"
                    y="128"
                    fill="rgba(0, 112, 243, 0.7)"
                    fontSize="13"
                    fontWeight="700"
                    fontFamily="Plus Jakarta Sans, sans-serif"
                  >
                    WARD 54 ZONE
                  </text>
                  <text
                    x="742"
                    y="404"
                    fill="rgba(22, 163, 74, 0.75)"
                    fontSize="13"
                    fontWeight="700"
                    fontFamily="Plus Jakarta Sans, sans-serif"
                  >
                    WARD 55 ZONE
                  </text>
                  <text
                    x="440"
                    y="236"
                    fill="rgba(71, 85, 105, 0.65)"
                    fontSize="10"
                    fontWeight="600"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    M1
                  </text>
                  <text
                    x="130"
                    y="314"
                    fill="rgba(71, 85, 105, 0.65)"
                    fontSize="10"
                    fontWeight="600"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    N12 Bypass
                  </text>
                  <text
                    x="574"
                    y="505"
                    fill="rgba(71, 85, 105, 0.6)"
                    fontSize="10"
                    fontWeight="600"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    Kliprivier Dr
                  </text>

                  {/* Supply Flow Connection Lines */}
                  {showSupplyLines &&
                    connectionLinks.map((link, idx) => (
                      <path
                        key={link.id}
                        d={buildCurvedPath(link.x1, link.y1, link.x2, link.y2, idx)}
                        fill="none"
                        stroke={link.color}
                        strokeWidth={2.4}
                        strokeOpacity={0.85}
                        strokeDasharray={link.dashed ? '6 5' : undefined}
                        strokeLinecap="round"
                      />
                    ))}

                  {/* Suburb Nodes */}
                  {filteredSuburbs.map((rec) => {
                    const pinColor = getWardPinColor(rec.wards);
                    const isSelected = selectedSuburbRecord?.suburb === rec.suburb;
                    const isHovered =
                      hoverTarget?.kind === 'suburb' && hoverTarget.record.suburb === rec.suburb;
                    const isDimmed = hasFocus && !highlightedSuburbs.has(rec.suburb);
                    const radius = isSelected || isHovered ? 10.5 : 8;
                    const offset = getLabelOffset(rec.labelAnchor, radius);

                    return (
                      <g
                        key={rec.suburb}
                        data-map-node="true"
                        transform={`translate(${rec.x}, ${rec.y})`}
                        opacity={isDimmed ? 0.25 : 1}
                        style={{ cursor: 'pointer' }}
                        onMouseEnter={() => setHoverTarget({ kind: 'suburb', record: rec })}
                        onMouseLeave={() => setHoverTarget(null)}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleSelectSuburb(rec.suburb, false);
                        }}
                      >
                        {(isSelected || isHovered) && (
                          <circle
                            r={radius + 5}
                            fill="none"
                            stroke={pinColor}
                            strokeWidth={2}
                            strokeOpacity={0.35}
                          />
                        )}
                        <circle
                          r={radius}
                          fill={pinColor}
                          stroke="#FFFFFF"
                          strokeWidth={2.2}
                        />
                        <text
                          x={offset.dx}
                          y={offset.dy}
                          textAnchor={offset.textAnchor}
                          fill="#1C252E"
                          fontSize={isSelected || isHovered ? 12 : 11}
                          fontWeight={isSelected || isHovered ? 700 : 600}
                          fontFamily="DM Sans, sans-serif"
                          stroke="#F3F6FA"
                          strokeWidth={3.2}
                          paintOrder="stroke"
                        >
                          {rec.suburb}
                        </text>
                      </g>
                    );
                  })}

                  {/* Infrastructure Nodes (Reservoirs, Towers, Direct Feeds) */}
                  {filteredAssets.map((asset) => {
                    const meta = INFRA_META[asset.type];
                    const isSelected =
                      selectedAssetRecord?.name === asset.name ||
                      (!selectedSuburbRecord && systemFilter === asset.name);
                    const isHovered =
                      hoverTarget?.kind === 'asset' && hoverTarget.asset.name === asset.name;
                    const isDimmed = hasFocus && !highlightedAssets.has(asset.name);
                    const radius = isSelected || isHovered ? 13 : 11;
                    const offset = getLabelOffset(asset.labelAnchor, radius);

                    return (
                      <g
                        key={asset.id}
                        data-map-node="true"
                        transform={`translate(${asset.x}, ${asset.y})`}
                        opacity={isDimmed ? 0.25 : 1}
                        style={{ cursor: 'pointer' }}
                        onMouseEnter={() => setHoverTarget({ kind: 'asset', asset })}
                        onMouseLeave={() => setHoverTarget(null)}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleSelectAsset(asset.name, false);
                        }}
                      >
                        {(isSelected || isHovered) && (
                          <circle
                            r={radius + 6}
                            fill="none"
                            stroke={meta.color}
                            strokeWidth={2.2}
                            strokeOpacity={0.4}
                          />
                        )}

                        {asset.type === 'reservoir' && (
                          <rect
                            x={-radius}
                            y={-radius}
                            width={radius * 2}
                            height={radius * 2}
                            rx={4}
                            fill={meta.color}
                            stroke="#FFFFFF"
                            strokeWidth={2}
                          />
                        )}

                        {asset.type === 'tower' && (
                          <circle
                            r={radius}
                            fill={meta.color}
                            stroke="#FFFFFF"
                            strokeWidth={2}
                          />
                        )}

                        {asset.type === 'direct_feed' && (
                          <polygon
                            points={`0,${-radius - 1} ${radius + 1},0 0,${radius + 1} ${-radius - 1},0`}
                            fill={meta.color}
                            stroke="#FFFFFF"
                            strokeWidth={2}
                          />
                        )}

                        <text
                          x={0}
                          y={3.8}
                          textAnchor="middle"
                          fill={meta.iconTextColor}
                          fontSize={10}
                          fontWeight={700}
                          fontFamily="JetBrains Mono, monospace"
                          style={{ pointerEvents: 'none' }}
                        >
                          {meta.shortCode}
                        </text>

                        <text
                          x={offset.dx}
                          y={offset.dy}
                          textAnchor={offset.textAnchor}
                          fill={meta.labelColor}
                          fontSize={isSelected || isHovered ? 11.5 : 10.5}
                          fontWeight={700}
                          fontFamily="DM Sans, sans-serif"
                          stroke="#F3F6FA"
                          strokeWidth={3.5}
                          paintOrder="stroke"
                        >
                          {shortenAssetLabel(asset.name)}
                        </text>
                      </g>
                    );
                  })}
                </g>
              </svg>
            </Box>

            <Divider />

            {/* Map Legend Footer */}
            <Box
              sx={{
                px: 2.5,
                py: 1.5,
                bgcolor: '#FFFFFF',
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                gap: { xs: 1.5, sm: 2.5 },
              }}
            >
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
                <Box
                  sx={{
                    width: 12,
                    height: 12,
                    borderRadius: '50%',
                    bgcolor: WARD_54_COLOR,
                  }}
                />
                <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 500 }}>
                  Ward 54 suburb
                </Typography>
              </Box>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
                <Box
                  sx={{
                    width: 12,
                    height: 12,
                    borderRadius: '50%',
                    bgcolor: WARD_55_COLOR,
                  }}
                />
                <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 500 }}>
                  Ward 55 suburb
                </Typography>
              </Box>
              <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
                <Box
                  sx={{
                    width: 12,
                    height: 12,
                    borderRadius: '50%',
                    bgcolor: BOTH_WARDS_COLOR,
                  }}
                />
                <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 500 }}>
                  Wards 54 &amp; 55
                </Typography>
              </Box>

              <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                ·
              </Typography>

              {(['reservoir', 'tower', 'direct_feed'] as InfrastructureType[]).map((type) => (
                <Box key={type} sx={{ display: 'flex', alignItems: 'center', gap: 0.75 }}>
                  <Box
                    sx={{
                      width: 16,
                      height: 16,
                      borderRadius: type === 'tower' ? '50%' : '4px',
                      bgcolor: INFRA_META[type].color,
                      color: INFRA_META[type].iconTextColor,
                      fontFamily: '"JetBrains Mono", monospace',
                      fontSize: '0.625rem',
                      fontWeight: 700,
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    {INFRA_META[type].shortCode}
                  </Box>
                  <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 500 }}>
                    {INFRA_META[type].label}
                  </Typography>
                </Box>
              ))}
            </Box>
          </Card>
        </Grid>

        {/* Right Inspector Panel */}
        <Grid size={{ xs: 12, lg: 4 }}>
          <Card sx={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
            <CardContent
              sx={{
                p: { xs: 2, sm: 2.5 },
                flex: 1,
                display: 'flex',
                flexDirection: 'column',
                maxHeight: { lg: 632 },
                overflowY: 'auto',
              }}
            >
              {selectedSuburbRecord ? (
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                  <Box
                    sx={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 1,
                    }}
                  >
                    <Button
                      size="small"
                      startIcon={<ArrowBackRounded sx={{ fontSize: 16 }} />}
                      onClick={() => setSelection(null)}
                      sx={{ minHeight: 32, px: 1 }}
                    >
                      All suburbs &amp; assets
                    </Button>
                    {onInspectSuburbOverview && (
                      <Button
                        size="small"
                        variant="outlined"
                        onClick={() => onInspectSuburbOverview(selectedSuburbRecord.suburb)}
                        sx={{ minHeight: 32, px: 1.25, fontSize: '0.75rem' }}
                      >
                        View reports
                      </Button>
                    )}
                  </Box>

                  <Box>
                    <Typography variant="h6" sx={{ fontWeight: 700, color: 'text.primary' }}>
                      {selectedSuburbRecord.suburb}
                    </Typography>
                    <Typography
                      variant="caption"
                      sx={{ color: 'text.secondary', display: 'block', mt: 0.5 }}
                    >
                      {selectedSuburbRecord.wardLabel} ·{' '}
                      {getSuburbInfrastructureNames(selectedSuburbRecord).length} linked JW supply{' '}
                      {getSuburbInfrastructureNames(selectedSuburbRecord).length === 1
                        ? 'system'
                        : 'systems'}
                    </Typography>
                  </Box>

                  {selectedSuburbRecord.notes.length > 0 && (
                    <Box
                      sx={{
                        px: 1.5,
                        py: 1,
                        borderRadius: 2,
                        bgcolor: '#DBEAFE',
                        border: '2px solid #0F0F14',
                        boxShadow: '2px 2px 0px #0F0F14',
                      }}
                    >
                      <Typography variant="caption" sx={{ color: '#0F0F14', fontWeight: 700 }}>
                        Upstream / Bulk Note: {selectedSuburbRecord.notes.join(' · ')}
                      </Typography>
                    </Box>
                  )}

                  <Divider />

                  <Box>
                    <Typography
                      variant="caption"
                      sx={{
                        fontWeight: 700,
                        color: 'text.secondary',
                        display: 'block',
                        mb: 0.75,
                      }}
                    >
                      JW Reservoirs ({selectedSuburbRecord.reservoirs.length})
                    </Typography>
                    {renderAssetButtons(
                      selectedSuburbRecord.reservoirs,
                      selectedSuburbRecord.reservoirsRaw,
                      'reservoir'
                    )}
                  </Box>

                  <Box>
                    <Typography
                      variant="caption"
                      sx={{
                        fontWeight: 700,
                        color: 'text.secondary',
                        display: 'block',
                        mb: 0.75,
                      }}
                    >
                      JW Towers ({selectedSuburbRecord.towers.length})
                    </Typography>
                    {renderAssetButtons(
                      selectedSuburbRecord.towers,
                      selectedSuburbRecord.towersRaw,
                      'tower'
                    )}
                  </Box>

                  <Box>
                    <Typography
                      variant="caption"
                      sx={{
                        fontWeight: 700,
                        color: 'text.secondary',
                        display: 'block',
                        mb: 0.75,
                      }}
                    >
                      JW Direct Feeds — RW Connection ({selectedSuburbRecord.directFeeds.length})
                    </Typography>
                    {renderAssetButtons(
                      selectedSuburbRecord.directFeeds,
                      selectedSuburbRecord.directFeedsRaw,
                      'direct_feed'
                    )}
                  </Box>
                </Box>
              ) : selectedAssetRecord ? (
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                  <Box
                    sx={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 1,
                    }}
                  >
                    <Button
                      size="small"
                      startIcon={<ArrowBackRounded sx={{ fontSize: 16 }} />}
                      onClick={() => {
                        setSelection(null);
                        if (systemFilter === selectedAssetRecord.name) {
                          setSystemFilter('all');
                        }
                      }}
                      sx={{ minHeight: 32, px: 1 }}
                    >
                      All suburbs &amp; assets
                    </Button>
                    <Button
                      size="small"
                      variant={systemFilter === selectedAssetRecord.name ? 'contained' : 'outlined'}
                      onClick={() =>
                        setSystemFilter((prev) =>
                          prev === selectedAssetRecord.name ? 'all' : selectedAssetRecord.name
                        )
                      }
                      sx={{ minHeight: 32, px: 1.25, fontSize: '0.75rem' }}
                    >
                      {systemFilter === selectedAssetRecord.name ? 'Filter active' : 'Isolate on map'}
                    </Button>
                  </Box>

                  <Box>
                    <Typography
                      variant="caption"
                      sx={{
                        color: INFRA_META[selectedAssetRecord.type].labelColor,
                        fontWeight: 700,
                      }}
                    >
                      {INFRA_META[selectedAssetRecord.type].label}
                    </Typography>
                    <Typography
                      variant="h6"
                      sx={{ fontWeight: 700, color: 'text.primary', mt: 0.25 }}
                    >
                      {selectedAssetRecord.name}
                    </Typography>
                    <Typography
                      variant="body2"
                      sx={{ color: 'text.secondary', mt: 0.75, lineHeight: 1.55 }}
                    >
                      {selectedAssetRecord.locationNote}
                    </Typography>
                  </Box>

                  <Divider />

                  {selectedAssetRecord.feedsAssetName ? (
                    <Box>
                      <Typography
                        variant="caption"
                        sx={{
                          fontWeight: 700,
                          color: 'text.secondary',
                          display: 'block',
                          mb: 1,
                        }}
                      >
                        Upstream Bulk Supply
                      </Typography>
                      <Box
                        component="button"
                        type="button"
                        onClick={() => handleSelectAsset(selectedAssetRecord.feedsAssetName!)}
                        sx={{
                          width: '100%',
                          textAlign: 'left',
                          px: 1.5,
                          py: 1.25,
                          borderRadius: 2,
                          border: '2px solid #0F0F14',
                          boxShadow: '2px 2px 0px #0F0F14',
                          bgcolor: '#FFFFFF',
                          cursor: 'pointer',
                          '&:hover': {
                            bgcolor: '#FFE4E6',
                          },
                        }}
                      >
                        <Typography variant="body2" sx={{ fontWeight: 600, color: 'text.primary' }}>
                          Feeds {selectedAssetRecord.feedsAssetName}
                        </Typography>
                        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                          Click to view suburbs supplied by {selectedAssetRecord.feedsAssetName}
                        </Typography>
                      </Box>
                    </Box>
                  ) : (
                    <Box>
                      <Typography
                        variant="caption"
                        sx={{
                          fontWeight: 700,
                          color: 'text.secondary',
                          display: 'block',
                          mb: 1,
                        }}
                      >
                        Suburbs fed by this system (
                        {(suburbsByAsset.get(selectedAssetRecord.name) ?? []).length})
                      </Typography>
                      <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.75 }}>
                        {(suburbsByAsset.get(selectedAssetRecord.name) ?? []).map(
                          ({ record, detail }) => (
                            <Box
                              key={`${record.suburb}-${detail ?? ''}`}
                              component="button"
                              type="button"
                              onClick={() => handleSelectSuburb(record.suburb)}
                              sx={{
                                width: '100%',
                                textAlign: 'left',
                                px: 1.5,
                                py: 1,
                                borderRadius: 2,
                                border: '2px solid #0F0F14',
                                boxShadow: '2px 2px 0px #0F0F14',
                                bgcolor: '#FFFFFF',
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'flex-start',
                                justifyContent: 'space-between',
                                gap: 1,
                                '&:hover': {
                                  bgcolor: '#EDE9FE',
                                },
                              }}
                            >
                              <Box sx={{ minWidth: 0 }}>
                                <Typography
                                  variant="body2"
                                  sx={{ fontWeight: 600, color: 'text.primary' }}
                                >
                                  {record.suburb}
                                </Typography>
                                {detail && (
                                  <Typography
                                    variant="caption"
                                    sx={{ color: 'text.secondary', display: 'block', lineHeight: 1.35 }}
                                  >
                                    {detail}
                                  </Typography>
                                )}
                              </Box>
                              <Typography
                                variant="caption"
                                sx={{ color: 'text.secondary', flexShrink: 0, mt: 0.2 }}
                              >
                                {record.wardLabel}
                              </Typography>
                            </Box>
                          )
                        )}
                      </Box>
                    </Box>
                  )}
                </Box>
              ) : (
                <Box sx={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                  <Box>
                    <Typography variant="h6" sx={{ fontWeight: 700, color: 'text.primary' }}>
                      Supply Directory
                    </Typography>
                    <Typography
                      variant="caption"
                      sx={{ color: 'text.secondary', display: 'block', mt: 0.25 }}
                    >
                      Select a suburb or JW infrastructure asset to trace its feeding connections and
                      extension coverage.
                    </Typography>
                  </Box>

                  <ToggleButtonGroup
                    value={directoryTab}
                    exclusive
                    size="small"
                    fullWidth
                    onChange={(_, val: 'suburbs' | 'systems' | null) => {
                      if (val !== null) setDirectoryTab(val);
                    }}
                    aria-label="Browse suburbs or supply systems"
                  >
                    <ToggleButton value="suburbs" sx={{ minHeight: 36 }}>
                      Suburbs ({filteredSuburbs.length})
                    </ToggleButton>
                    <ToggleButton value="systems" sx={{ minHeight: 36 }}>
                      Systems ({filteredAssets.length})
                    </ToggleButton>
                  </ToggleButtonGroup>

                  <Divider />

                  {directoryTab === 'suburbs' ? (
                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.75 }}>
                      {filteredSuburbs.length === 0 ? (
                        <Typography variant="body2" sx={{ color: 'text.secondary', py: 2 }}>
                          No suburbs match the current filters.
                        </Typography>
                      ) : (
                        filteredSuburbs.map((rec) => {
                          const totalFeeds = getSuburbInfrastructureNames(rec).length;
                          return (
                            <Box
                              key={rec.suburb}
                              component="button"
                              type="button"
                              onClick={() => handleSelectSuburb(rec.suburb)}
                              sx={{
                                width: '100%',
                                textAlign: 'left',
                                px: 1.5,
                                py: 1,
                                borderRadius: 2,
                                border: '2px solid #0F0F14',
                                boxShadow: '2px 2px 0px #0F0F14',
                                bgcolor: '#FFFFFF',
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                gap: 1,
                                '&:hover': {
                                  bgcolor: '#DBEAFE',
                                },
                              }}
                            >
                              <Box sx={{ minWidth: 0 }}>
                                <Typography
                                  variant="body2"
                                  sx={{ fontWeight: 700, color: 'text.primary' }}
                                >
                                  {rec.suburb}
                                </Typography>
                                <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                                  {rec.wardLabel}
                                </Typography>
                              </Box>
                              <Typography
                                variant="caption"
                                sx={{
                                  color: 'text.secondary',
                                  fontVariantNumeric: 'tabular-nums',
                                  flexShrink: 0,
                                }}
                              >
                                {totalFeeds} {totalFeeds === 1 ? 'system' : 'systems'}
                              </Typography>
                            </Box>
                          );
                        })
                      )}
                    </Box>
                  ) : (
                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.75 }}>
                      {filteredAssets.length === 0 ? (
                        <Typography variant="body2" sx={{ color: 'text.secondary', py: 2 }}>
                          No supply assets match the current filters.
                        </Typography>
                      ) : (
                        filteredAssets.map((asset) => {
                          const meta = INFRA_META[asset.type];
                          const served = (suburbsByAsset.get(asset.name) ?? []).length;
                          return (
                            <Box
                              key={asset.id}
                              component="button"
                              type="button"
                              onClick={() => handleSelectAsset(asset.name)}
                              sx={{
                                width: '100%',
                                textAlign: 'left',
                                px: 1.5,
                                py: 1,
                                borderRadius: 2,
                                border: '2px solid #0F0F14',
                                boxShadow: '2px 2px 0px #0F0F14',
                                bgcolor: '#FFFFFF',
                                cursor: 'pointer',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                gap: 1,
                                '&:hover': {
                                  bgcolor: meta.bg,
                                },
                              }}
                            >
                              <Box
                                sx={{ display: 'flex', alignItems: 'center', gap: 1, minWidth: 0 }}
                              >
                                <Box
                                  component="span"
                                  sx={{
                                    width: 22,
                                    height: 22,
                                    borderRadius: 1,
                                    bgcolor: meta.color,
                                    color: meta.iconTextColor,
                                    fontFamily: '"JetBrains Mono", monospace',
                                    fontSize: '0.7rem',
                                    fontWeight: 700,
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    justifyContent: 'center',
                                    flexShrink: 0,
                                  }}
                                >
                                  {meta.shortCode}
                                </Box>
                                <Box sx={{ minWidth: 0 }}>
                                  <Typography
                                    variant="body2"
                                    sx={{ fontWeight: 600, color: 'text.primary' }}
                                  >
                                    {asset.name}
                                  </Typography>
                                  <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                                    {meta.label}
                                  </Typography>
                                </Box>
                              </Box>
                              <Typography
                                variant="caption"
                                sx={{
                                  color: 'text.secondary',
                                  fontVariantNumeric: 'tabular-nums',
                                  flexShrink: 0,
                                }}
                              >
                                {asset.feedsAssetName ? 'Upstream' : `${served} suburbs`}
                              </Typography>
                            </Box>
                          );
                        })
                      )}
                    </Box>
                  )}
                </Box>
              )}
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      {/* Full Supply Breakdown Matrix */}
      <Card>
        <Box
          sx={{
            px: { xs: 2, sm: 3 },
            py: 2,
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 1.5,
          }}
        >
          <Box>
            <Typography variant="h6" sx={{ color: 'text.primary' }}>
              Suburb-by-Suburb JW Water Supply Matrix
            </Typography>
            <Typography variant="caption" sx={{ color: 'text.secondary' }}>
              Click any row to highlight that suburb&apos;s feeding reservoirs, towers, and Rand
              Water direct feeds on the map.
            </Typography>
          </Box>
          {selection && (
            <Button
              size="small"
              variant="outlined"
              onClick={() => setSelection(null)}
              sx={{ minHeight: 34 }}
            >
              Clear selection
            </Button>
          )}
        </Box>
        <Divider />
        <TableContainer>
          <Table size="small" aria-label="Suburb water supply matrix">
            <TableHead>
              <TableRow sx={{ bgcolor: '#EDE9FE' }}>
                <TableCell sx={{ fontWeight: 800, whiteSpace: 'nowrap' }}>Suburb</TableCell>
                <TableCell sx={{ fontWeight: 800 }}>JW Reservoirs</TableCell>
                <TableCell sx={{ fontWeight: 800 }}>JW Towers</TableCell>
                <TableCell sx={{ fontWeight: 800 }}>JW Direct Feeds (RW Connection)</TableCell>
                <TableCell sx={{ fontWeight: 800 }}>Upstream / Bulk Notes</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {filteredSuburbs.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} align="center" sx={{ py: 4, color: 'text.secondary' }}>
                    No suburbs match your current ward or supply system filters.
                  </TableCell>
                </TableRow>
              ) : (
                filteredSuburbs.map((rec) => {
                  const isRowSelected =
                    selection?.kind === 'suburb' && selection.name === rec.suburb;
                  return (
                    <TableRow
                      key={rec.suburb}
                      hover
                      selected={isRowSelected}
                      onClick={() => handleSelectSuburb(rec.suburb, false)}
                      sx={{
                        cursor: 'pointer',
                        '&.Mui-selected': {
                          bgcolor: '#DBEAFE',
                          '&:hover': { bgcolor: '#BFDBFE' },
                        },
                      }}
                    >
                      <TableCell sx={{ whiteSpace: 'nowrap', verticalAlign: 'top' }}>
                        <Typography variant="body2" sx={{ fontWeight: 700, color: 'text.primary' }}>
                          {rec.suburb}
                        </Typography>
                        <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                          {rec.wardLabel}
                        </Typography>
                      </TableCell>
                      <TableCell sx={{ fontSize: '0.8125rem', color: 'text.primary', verticalAlign: 'top' }}>
                        {rec.reservoirsRaw}
                      </TableCell>
                      <TableCell sx={{ fontSize: '0.8125rem', color: 'text.primary', verticalAlign: 'top' }}>
                        {rec.towersRaw}
                      </TableCell>
                      <TableCell sx={{ fontSize: '0.8125rem', color: 'text.primary', verticalAlign: 'top' }}>
                        {rec.directFeedsRaw}
                      </TableCell>
                      <TableCell sx={{ fontSize: '0.8125rem', color: 'text.secondary', verticalAlign: 'top' }}>
                        {rec.notes.length > 0 ? rec.notes.join(' · ') : '—'}
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </TableContainer>
        <Divider />
        <Box
          sx={{
            px: { xs: 2, sm: 3 },
            py: 1.75,
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: 2,
            bgcolor: '#F5F4F8',
          }}
        >
          <Typography variant="caption" sx={{ fontWeight: 700, color: 'text.secondary' }}>
            Official data sources:
          </Typography>
          {JW_SOURCES.map((src) => (
            <Link
              key={src.url}
              href={src.url}
              target="_blank"
              rel="noopener noreferrer"
              underline="hover"
              sx={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 0.5,
                fontSize: '0.75rem',
                fontWeight: 600,
                color: 'primary.main',
              }}
            >
              <span>{src.label}</span>
              <OpenInNewRounded sx={{ fontSize: 13 }} aria-hidden="true" />
            </Link>
          ))}
        </Box>
      </Card>
    </Box>
  );
}
