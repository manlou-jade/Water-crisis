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
  }
> = {
  HEALTHY: {
    label: 'Healthy',
    Icon: CheckCircleOutlineRounded,
    color: '#0F0F14',
    bg: '#BBF7D0',
  },
  DEGRADED: {
    label: 'Degraded',
    Icon: WarningAmberRounded,
    color: '#0F0F14',
    bg: '#FFD600',
  },
  CRITICAL: {
    label: 'Critical',
    Icon: ErrorOutlineRounded,
    color: '#FFFFFF',
    bg: '#DC2626',
  },
  UNKNOWN: {
    label: 'Unknown',
    Icon: HelpOutlineRounded,
    color: '#0F0F14',
    bg: '#F4F3F8',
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
          color: health === 'CRITICAL' ? '#DC2626' : '#0F0F14',
        }}
      >
        <Icon sx={{ fontSize: 15 }} aria-hidden="true" />
        <Typography component="span" variant="caption" sx={{ fontWeight: 700, color: 'inherit' }}>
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
        py: 0.45,
        borderRadius: 1.5,
        border: '1.5px solid #0F0F14',
        boxShadow: '2px 2px 0px #0F0F14',
        bgcolor: meta.bg,
        color: meta.color,
        whiteSpace: 'nowrap',
        flexShrink: 0,
      }}
    >
      <Icon sx={{ fontSize: 15 }} aria-hidden="true" />
      <Typography component="span" variant="caption" sx={{ fontWeight: 700, color: 'inherit' }}>
        {meta.label}
      </Typography>
    </Box>
  );
}
