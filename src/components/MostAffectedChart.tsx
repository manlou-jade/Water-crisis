import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Typography from '@mui/material/Typography';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { SuburbCount } from '../types/water';

interface MostAffectedChartProps {
  data: SuburbCount[];
  selectedSuburb: string;
  onSelectSuburb: (suburb: string) => void;
}

export function MostAffectedChart({
  data,
  selectedSuburb,
  onSelectSuburb,
}: MostAffectedChartProps) {
  const chartHeight = Math.max(220, data.length * 38 + 32);

  return (
    <Card component="section" aria-labelledby="most-affected-heading">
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
            <Typography id="most-affected-heading" variant="h6" sx={{ color: 'text.primary' }}>
              Most affected suburbs
            </Typography>
            <Typography variant="body2" sx={{ color: 'text.secondary', mt: 0.25 }}>
              Unique SePush supply &amp; outage reports per suburb. Tap any suburb bar to view
              its linked Official City of Johannesburg Outage Alerts below.
            </Typography>
          </Box>
          {selectedSuburb !== 'all' && (
            <Button
              size="small"
              variant="outlined"
              onClick={() => onSelectSuburb('all')}
              sx={{ minHeight: 36, whiteSpace: 'nowrap' }}
            >
              Showing {selectedSuburb} · Clear
            </Button>
          )}
        </Box>

        {data.length === 0 ? (
          <Typography variant="body2" sx={{ py: 6, textAlign: 'center', color: 'text.secondary' }}>
            No supply reports recorded for this ward and time period.
          </Typography>
        ) : (
          <Box sx={{ width: '100%', height: chartHeight }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={data}
                layout="vertical"
                margin={{ top: 4, right: 20, left: 4, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="#CBD5E1" />
                <XAxis
                  type="number"
                  allowDecimals={false}
                  tick={{ fill: '#0F0F14', fontSize: 12, fontWeight: 600 }}
                  axisLine={{ stroke: '#0F0F14', strokeWidth: 2 }}
                  tickLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="suburb"
                  width={126}
                  tick={{ fill: '#0F0F14', fontSize: 12, fontWeight: 600 }}
                  axisLine={{ stroke: '#0F0F14', strokeWidth: 2 }}
                  tickLine={false}
                />
                <Tooltip
                  cursor={{ fill: 'rgba(109, 40, 217, 0.08)' }}
                  content={({ active, payload }) => {
                    if (!active || !payload || !payload.length) return null;
                    const item = payload[0].payload as SuburbCount;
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
                          {item.suburb}
                        </Typography>
                        <Typography
                          variant="caption"
                          sx={{
                            color: 'text.secondary',
                            display: 'block',
                            fontVariantNumeric: 'tabular-nums',
                          }}
                        >
                          {item.count} {item.count === 1 ? 'supply report' : 'supply reports'}{' '}
                          (Ward {item.ward})
                        </Typography>
                        {item.officialCount > 0 && (
                          <Typography
                            variant="caption"
                            sx={{
                              color: '#6D28D9',
                              display: 'block',
                              fontWeight: 700,
                              fontVariantNumeric: 'tabular-nums',
                            }}
                          >
                            {item.officialCount} official CoJ / JW{' '}
                            {item.officialCount === 1 ? 'alert' : 'alerts'}
                          </Typography>
                        )}
                        <Typography
                          variant="caption"
                          sx={{ color: 'text.secondary', display: 'block', mt: 0.25 }}
                        >
                          Tap bar to view linked Official Alerts
                        </Typography>
                      </Box>
                    );
                  }}
                />
                <Bar
                  dataKey="count"
                  radius={[0, 4, 4, 0]}
                  maxBarSize={24}
                  style={{ cursor: 'pointer' }}
                  onClick={(entry) => {
                    const payload = (entry as unknown as { payload?: SuburbCount })?.payload;
                    const clickedSuburb = payload?.suburb;
                    if (clickedSuburb) {
                      onSelectSuburb(clickedSuburb === selectedSuburb ? 'all' : clickedSuburb);
                    }
                  }}
                >
                  {data.map((entry) => {
                    const isSelected = selectedSuburb === entry.suburb;
                    const dimmed = selectedSuburb !== 'all' && !isSelected;
                    let fill = '#2563EB';
                    if (isSelected) fill = '#6D28D9';
                    else if (dimmed) fill = '#CBD5E1';
                    return (
                      <Cell
                        key={entry.suburb}
                        fill={fill}
                        stroke="#0F0F14"
                        strokeWidth={1.5}
                      />
                    );
                  })}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </Box>
        )}
      </CardContent>
    </Card>
  );
}
