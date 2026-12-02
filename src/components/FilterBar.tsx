import Box from '@mui/material/Box';
import Container from '@mui/material/Container';
import FormControl from '@mui/material/FormControl';
import FormControlLabel from '@mui/material/FormControlLabel';
import MenuItem from '@mui/material/MenuItem';
import Select from '@mui/material/Select';
import Switch from '@mui/material/Switch';
import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import type { TimeRange, WardFilter } from '../types/water';

interface FilterBarProps {
  wardFilter: WardFilter;
  onWardChange: (ward: WardFilter) => void;
  suburbFilter: string;
  onSuburbChange: (suburb: string) => void;
  suburbOptions: string[];
  timeRange: TimeRange;
  onTimeRangeChange: (range: TimeRange) => void;
  supplyOnly: boolean;
  onSupplyOnlyChange: (value: boolean) => void;
}

const TIME_RANGE_OPTIONS: Array<{ value: TimeRange; label: string }> = [
  { value: '1d', label: 'Day' },
  { value: '7d', label: 'Week' },
  { value: 'this_month', label: 'This month (from 1st)' },
  { value: '30d', label: 'Last 30 days' },
  { value: '3m', label: '3 months' },
  { value: '6m', label: '6 months' },
  { value: '1y', label: '1 year' },
  { value: 'all', label: 'All time' },
];

export function FilterBar({
  wardFilter,
  onWardChange,
  suburbFilter,
  onSuburbChange,
  suburbOptions,
  timeRange,
  onTimeRangeChange,
  supplyOnly,
  onSupplyOnlyChange,
}: FilterBarProps) {
  return (
    <Box
      component="section"
      aria-label="Dashboard filters"
      sx={{
        position: 'sticky',
        top: 0,
        zIndex: 30,
        bgcolor: 'rgba(255, 255, 255, 0.94)',
        backdropFilter: 'blur(8px)',
        borderBottom: '1px solid rgba(145, 158, 171, 0.2)',
      }}
    >
      <Container maxWidth="lg" sx={{ py: 1.25 }}>
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
          <Box
            sx={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 1.25,
            }}
          >
            <Box
              sx={{
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                gap: 1,
                flex: '1 1 320px',
                minWidth: 0,
              }}
            >
              <ToggleButtonGroup
                value={wardFilter}
                exclusive
                size="small"
                onChange={(_, val: WardFilter | null) => {
                  if (val !== null) onWardChange(val);
                }}
                aria-label="Ward filter"
                sx={{ flexShrink: 0 }}
              >
                <ToggleButton
                  value="all"
                  sx={{ minHeight: 38, px: { xs: 1.25, sm: 1.75 }, whiteSpace: 'nowrap' }}
                >
                  All wards
                </ToggleButton>
                <ToggleButton
                  value="54"
                  sx={{ minHeight: 38, px: { xs: 1.25, sm: 1.75 }, whiteSpace: 'nowrap' }}
                >
                  Ward 54
                </ToggleButton>
                <ToggleButton
                  value="55"
                  sx={{ minHeight: 38, px: { xs: 1.25, sm: 1.75 }, whiteSpace: 'nowrap' }}
                >
                  Ward 55
                </ToggleButton>
              </ToggleButtonGroup>

              <FormControl size="small" sx={{ flex: 1, minWidth: 140, maxWidth: { sm: 240 } }}>
                <Select
                  id="suburb-select"
                  value={suburbFilter}
                  onChange={(e) => onSuburbChange(e.target.value)}
                  inputProps={{ 'aria-label': 'Filter by suburb' }}
                  sx={{
                    minHeight: 38,
                    borderRadius: 2.5,
                    bgcolor: '#FFFFFF',
                    fontSize: { xs: '0.8125rem', sm: '0.875rem' },
                    fontWeight: 500,
                  }}
                >
                  <MenuItem value="all">All suburbs</MenuItem>
                  {suburbOptions.map((suburb) => (
                    <MenuItem key={suburb} value={suburb}>
                      {suburb}
                    </MenuItem>
                  ))}
                </Select>
              </FormControl>
            </Box>

            <FormControlLabel
              control={
                <Switch
                  checked={supplyOnly}
                  onChange={(e) => onSupplyOnlyChange(e.target.checked)}
                  color="primary"
                />
              }
              label="Supply reports only"
              sx={{
                m: 0,
                minHeight: 38,
                '& .MuiFormControlLabel-label': {
                  fontSize: { xs: '0.75rem', sm: '0.875rem' },
                  fontWeight: 500,
                  color: '#1C252E',
                  whiteSpace: 'nowrap',
                },
              }}
            />
          </Box>

          <Box sx={{ display: 'flex', alignItems: 'center' }}>
            <ToggleButtonGroup
              value={timeRange}
              exclusive
              size="small"
              onChange={(_, val: TimeRange | null) => {
                if (val !== null) onTimeRangeChange(val);
              }}
              aria-label="Time range filter"
              sx={{
                flexWrap: 'wrap',
                gap: 0.5,
                '& .MuiToggleButtonGroup-grouped': {
                  border: '1px solid rgba(145, 158, 171, 0.28) !important',
                  borderRadius: '10px !important',
                  ml: '0 !important',
                },
              }}
            >
              {TIME_RANGE_OPTIONS.map((opt) => (
                <ToggleButton
                  key={opt.value}
                  value={opt.value}
                  sx={{
                    minHeight: 34,
                    px: { xs: 1.15, sm: 1.5 },
                    fontSize: { xs: '0.75rem', sm: '0.8125rem' },
                    whiteSpace: 'nowrap',
                  }}
                >
                  {opt.label}
                </ToggleButton>
              ))}
            </ToggleButtonGroup>
          </Box>
        </Box>
      </Container>
    </Box>
  );
}
