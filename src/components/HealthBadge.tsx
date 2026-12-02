import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import CheckCircleOutlineRounded from '@mui/icons-material/CheckCircleOutlineRounded';
import WarningAmberRounded from '@mui/icons-material/WarningAmberRounded';
import ErrorOutlineRounded from '@mui/icons-material/ErrorOutlineRounded';
import HelpOutlineRounded from '@mui/icons-material/HelpOutlineRounded';
import type { HealthState } from '../types/water';

interface HealthBadgeProps {
  health: HealthState;
  compact?: boolean;
}

const HEALTH_META: Record<
  HealthState,
  {
    label: string;
    Icon: typeof CheckCircleOutlineRounded;
    color: string;
    bg: string;
    border: string;
  }
> = {
  HEALTHY: {
    label: 'Healthy',
    Icon: CheckCircleOutlineRounded,
    color: '#007867',
    bg: '#E6F4F1',
    border: '#B2DFD7',
  },
  DEGRADED: {
    label: 'Degraded',
    Icon: WarningAmberRounded,
    color: '#B76E00',
    bg: '#FFF5CC',
    border: '#F2D379',
  },
  CRITICAL: {
    label: 'Critical',
    Icon: ErrorOutlineRounded,
    color: '#C2410C',
    bg: '#FFE9D5',
    border: '#F9B889',
  },
  UNKNOWN: {
    label: 'Unknown',
    Icon: HelpOutlineRounded,
    color: '#637381',
    bg: '#F4F6F8',
    border: '#DFE3E8',
  },
};

export function HealthBadge({ health, compact = false }: HealthBadgeProps) {
  const meta = HEALTH_META[health] ?? HEALTH_META.UNKNOWN;
  const { Icon } = meta;

  if (compact) {
    return (
      <Box
        component="span"
        sx={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 0.5,
          color: meta.color,
        }}
      >
        <Icon sx={{ fontSize: 15 }} aria-hidden="true" />
        <Typography component="span" variant="caption" sx={{ fontWeight: 600, color: 'inherit' }}>
          {meta.label}
        </Typography>
      </Box>
    );
  }

  return (
    <Box
      component="span"
      sx={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 0.75,
        px: 1.25,
        py: 0.5,
        borderRadius: 1.5,
        border: `1px solid ${meta.border}`,
        bgcolor: meta.bg,
        color: meta.color,
        whiteSpace: 'nowrap',
        flexShrink: 0,
      }}
    >
      <Icon sx={{ fontSize: 15 }} aria-hidden="true" />
      <Typography component="span" variant="caption" sx={{ fontWeight: 600, color: 'inherit' }}>
        {meta.label}
      </Typography>
    </Box>
  );
}
