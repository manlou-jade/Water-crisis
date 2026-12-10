import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import Typography from '@mui/material/Typography';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { TrendGranularity, TrendPoint } from '../types/water';

interface TrendChartProps {
  data: TrendPoint[];
  granularity: TrendGranularity;
  onGranularityChange: (g: TrendGranularity) => void;
  scopeLabel: string;
}

export function TrendChart({
  data,
  granularity,
  onGranularityChange,
  scopeLabel,
}: TrendChartProps) {
  const fewPoints = data.length > 0 && data.length < 3;

  return (
    <Card component="section" aria-labelledby="trend-heading">
      <CardContent sx={{ p: { xs: 2.25, sm: 3 } }}>
        <Box
          sx={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            gap: 1.5,
            mb: 2.5,
          }}
        >
          <Box>
            <Typography id="trend-heading" variant="h6" sx={{ color: 'text.primary' }}>
              Trend over time
            </Typography>
            <Typography variant="body2" sx={{ color: 'text.secondary', mt: 0.25 }}>
              {scopeLabel} ·{' '}
              {granularity === 'daily'
                ? 'Daily (SAST)'
                : granularity === 'weekly'
                  ? 'ISO weeks'
                  : 'Calendar months'}
            </Typography>
          </Box>

          <ToggleButtonGroup
            value={granularity}
            exclusive
            size="small"
            onChange={(_, val: TrendGranularity | null) => {
              if (val !== null) onGranularityChange(val);
            }}
            aria-label="Trend grouping"
          >
            <ToggleButton value="daily" sx={{ minHeight: 38, px: 1.5 }}>
              Daily
            </ToggleButton>
            <ToggleButton value="weekly" sx={{ minHeight: 38, px: 1.5 }}>
              Weekly
            </ToggleButton>
            <ToggleButton value="monthly" sx={{ minHeight: 38, px: 1.5 }}>
              Monthly
            </ToggleButton>
          </ToggleButtonGroup>
        </Box>

        {data.length === 0 ? (
          <Typography variant="body2" sx={{ py: 6, textAlign: 'center', color: 'text.secondary' }}>
            No supply reports in this period yet. Trends build up as days of data accumulate.
          </Typography>
        ) : (
          <>
            <Box sx={{ width: '100%', height: 245 }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data} margin={{ top: 8, right: 12, left: -12, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#CBD5E1" />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: '#0F0F14', fontSize: 12, fontWeight: 600 }}
                    axisLine={{ stroke: '#0F0F14', strokeWidth: 2 }}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fill: '#0F0F14', fontSize: 12, fontWeight: 600 }}
                    axisLine={{ stroke: '#0F0F14', strokeWidth: 2 }}
                    tickLine={false}
                  />
                  <Tooltip
                    cursor={{ fill: 'rgba(109, 40, 217, 0.08)' }}
                    content={({ active, payload }) => {
                      if (!active || !payload || !payload.length) return null;
                      const item = payload[0].payload as TrendPoint;
                      return (
                        <Box
                          sx={{
                            bgcolor: '#FFFFFF',
                            border: '2px solid #0F0F14',
                            borderRadius: 2,
                            px: 1.5,
                            py: 1,
                            boxShadow: '4px 4px 0px #0F0F14',
                          }}
                        >
                          <Typography variant="caption" sx={{ fontWeight: 800, display: 'block' }}>
                            {item.fullLabel}
                          </Typography>
                          <Typography
                            variant="caption"
                            sx={{
                              color: 'text.secondary',
                              display: 'block',
                              fontVariantNumeric: 'tabular-nums',
                            }}
                          >
                            {item.count} {item.count === 1 ? 'supply report' : 'supply reports'}
                          </Typography>
                          {item.officialCount > 0 && (
                            <Typography
                              variant="caption"
                              sx={{
                                color: '#6D28D9',
                                fontWeight: 700,
                                display: 'block',
                                fontVariantNumeric: 'tabular-nums',
                              }}
                            >
                              {item.officialCount} official{' '}
                              {item.officialCount === 1 ? 'mention' : 'mentions'}
                            </Typography>
                          )}
                        </Box>
                      );
                    }}
                  />
                  <Bar
                    dataKey="count"
                    fill="#6D28D9"
                    stroke="#0F0F14"
                    strokeWidth={1.5}
                    radius={[4, 4, 0, 0]}
                    maxBarSize={40}
                  />
                </BarChart>
              </ResponsiveContainer>
            </Box>
            {fewPoints && (
              <Typography
                variant="caption"
                sx={{ display: 'block', mt: 1.5, color: 'text.secondary' }}
              >
                Early days of tracking — trends build up as days of data accumulate.
              </Typography>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
