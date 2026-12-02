import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Divider from '@mui/material/Divider';
import Typography from '@mui/material/Typography';
import LocalFireDepartmentOutlined from '@mui/icons-material/LocalFireDepartmentOutlined';
import type { HotspotSuburb } from '../types/water';
import { formatWardLabel } from '../utils/analytics';
import { HealthBadge } from './HealthBadge';

interface RecurringHotspotsProps {
  hotspots: HotspotSuburb[];
  selectedSuburb: string;
  onSelectSuburb: (suburb: string) => void;
}

function FourWeekSparkline({ series }: { series: HotspotSuburb['weeklySeries'] }) {
  const max = Math.max(1, ...series.map((s) => s.count));
  const width = 88;
  const height = 28;
  const padX = 6;
  const padY = 5;
  const usableW = width - padX * 2;
  const usableH = height - padY * 2;

  const points = series.map((pt, idx) => {
    const x = padX + (idx / Math.max(1, series.length - 1)) * usableW;
    const y = padY + usableH - (pt.count / max) * usableH;
    return { x, y, ...pt };
  });

  const polyline = points.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const summaryLabel = series.map((s) => `${s.weekLabel}: ${s.count}`).join(', ');

  return (
    <Box
      sx={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', flexShrink: 0 }}
      title={summaryLabel}
    >
      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={`4-week supply note trend: ${summaryLabel}`}
        style={{ overflow: 'visible' }}
      >
        <line
          x1={padX}
          y1={height - padY}
          x2={width - padX}
          y2={height - padY}
          stroke="#DFE3E8"
          strokeWidth={1}
        />
        <polyline
          fill="none"
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
          points={polyline}
          stroke="#C2410C"
        />
        {points.map((p) => (
          <circle
            key={p.weekKey}
            cx={p.x}
            cy={p.y}
            r={p.count > 0 ? 2.75 : 2}
            fill={p.count > 0 ? '#C2410C' : '#CBD5E1'}
          />
        ))}
      </svg>
      <Typography
        variant="caption"
        sx={{ color: 'text.secondary', fontVariantNumeric: 'tabular-nums', mt: 0.25 }}
      >
        {series.map((s) => s.count).join(' · ')}
      </Typography>
    </Box>
  );
}

export function RecurringHotspots({
  hotspots,
  selectedSuburb,
  onSelectSuburb,
}: RecurringHotspotsProps) {
  return (
    <Card component="section" aria-labelledby="hotspots-heading">
      <CardContent sx={{ p: { xs: 2.25, sm: 3 } }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <LocalFireDepartmentOutlined sx={{ color: '#C2410C', fontSize: 20 }} aria-hidden="true" />
          <Typography id="hotspots-heading" variant="h6" sx={{ color: 'text.primary' }}>
            Recurring hotspots
          </Typography>
        </Box>
        <Typography variant="body2" sx={{ color: 'text.secondary', mt: 0.25, mb: 2 }}>
          Suburbs with water-supply notes in at least 3 of the last 4 weeks.
        </Typography>

        {hotspots.length === 0 ? (
          <Box
            sx={{
              py: 4,
              px: 2,
              borderRadius: 2,
              bgcolor: '#F4F6F8',
              textAlign: 'center',
            }}
          >
            <Typography variant="body2" sx={{ color: 'text.primary', fontWeight: 500 }}>
              No recurring hotspots detected in the last 4 weeks for this ward.
            </Typography>
            <Typography variant="caption" sx={{ color: 'text.secondary', display: 'block', mt: 0.5 }}>
              Suburbs appear here once they record supply notes across 3 or more weeks in a 4-week window.
            </Typography>
          </Box>
        ) : (
          <Box>
            {hotspots.map((item, idx) => {
              const isSelected = selectedSuburb === item.suburb;
              return (
                <Box key={item.suburb}>
                  {idx > 0 && <Divider />}
                  <Box
                    component="button"
                    type="button"
                    onClick={() => onSelectSuburb(isSelected ? 'all' : item.suburb)}
                    sx={{
                      width: '100%',
                      border: 0,
                      borderRadius: 2,
                      px: 1.5,
                      py: 1.5,
                      my: 0.25,
                      minHeight: 60,
                      textAlign: 'left',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 2,
                      bgcolor: isSelected ? '#E6F2FA' : 'transparent',
                      '&:hover': {
                        bgcolor: isSelected ? '#D7EBF8' : '#F4F6F8',
                      },
                    }}
                  >
                    <Box sx={{ minWidth: 0 }}>
                      <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap' }}>
                        <Typography variant="subtitle2" sx={{ fontWeight: 700, color: 'text.primary' }}>
                          {item.suburb}
                        </Typography>
                        <HealthBadge health={item.latestHealth} compact />
                      </Box>
                      <Typography
                        variant="caption"
                        sx={{
                          color: 'text.secondary',
                          display: 'block',
                          mt: 0.25,
                          fontVariantNumeric: 'tabular-nums',
                        }}
                      >
                        {formatWardLabel(item.ward)} · {item.weeksActive} of 4 weeks ·{' '}
                        {item.totalNotes} {item.totalNotes === 1 ? 'note' : 'notes'}
                      </Typography>
                    </Box>

                    <FourWeekSparkline series={item.weeklySeries} />
                  </Box>
                </Box>
              );
            })}
          </Box>
        )}
      </CardContent>
    </Card>
  );
}
