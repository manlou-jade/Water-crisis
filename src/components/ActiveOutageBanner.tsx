import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Container from '@mui/material/Container';
import Typography from '@mui/material/Typography';
import BoltRounded from '@mui/icons-material/BoltRounded';
import CampaignRounded from '@mui/icons-material/CampaignRounded';
import CheckCircleRounded from '@mui/icons-material/CheckCircleRounded';
import EditNoteRounded from '@mui/icons-material/EditNoteRounded';
import WarningAmberRounded from '@mui/icons-material/WarningAmberRounded';
import WaterDropRounded from '@mui/icons-material/WaterDropRounded';
import {
  formatBannerTimeSAST,
  type BannerOutageItem,
  type ManualOutageStatus,
} from '../lib/outageBanner';
import { BRUTAL_YELLOW, INK_BLACK } from '../theme';
import { formatJHBDateTime } from '../utils/time';

interface ActiveOutageBannerProps {
  outages: BannerOutageItem[];
  ward124Enabled: boolean;
  latestApiFetchedAt?: string | null;
  loading?: boolean;
  isAdmin?: boolean;
  previewMode?: boolean;
  onSelectSuburb?: (suburb: string) => void;
  onManageBanner?: () => void;
}

const BADGE_META: Record<
  Exclude<ManualOutageStatus, 'cleared'>,
  {
    label: string;
    bg: string;
    color: string;
    Icon: typeof WaterDropRounded;
  }
> = {
  active_water: {
    label: 'Water Outage',
    bg: '#2563EB',
    color: '#FFFFFF',
    Icon: WaterDropRounded,
  },
  active_electricity: {
    label: 'Electricity Outage',
    bg: '#FACC15',
    color: INK_BLACK,
    Icon: BoltRounded,
  },
  both_out: {
    label: 'Both Out',
    bg: '#DC2626',
    color: '#FFFFFF',
    Icon: WarningAmberRounded,
  },
};

export function ActiveOutageBanner({
  outages,
  ward124Enabled,
  latestApiFetchedAt = null,
  loading = false,
  isAdmin = false,
  previewMode = false,
  onSelectSuburb,
  onManageBanner,
}: ActiveOutageBannerProps) {
  const wardsLabel = ward124Enabled ? 'Wards 54, 55 & 124' : 'Wards 54 & 55';
  const lastSyncText = latestApiFetchedAt
    ? `Last SePush sync: ${formatJHBDateTime(latestApiFetchedAt)} SAST`
    : null;

  if (loading && outages.length === 0) {
    return (
      <Box
        component={previewMode ? 'div' : 'section'}
        aria-label="Active Outage News Flash"
        sx={{
          bgcolor: '#1E1B4B',
          color: '#FFFFFF',
          borderBottom: previewMode ? 'none' : `2.5px solid ${INK_BLACK}`,
          border: previewMode ? `2px solid ${INK_BLACK}` : undefined,
          borderRadius: previewMode ? 2.5 : 0,
        }}
      >
        <Container maxWidth={previewMode ? false : 'lg'} sx={{ py: 1.25 }}>
          <Typography
            variant="body2"
            sx={{ color: '#E0E7FF', fontWeight: 600, fontSize: '0.875rem' }}
          >
            Checking active outage alerts for {wardsLabel}...
          </Typography>
        </Container>
      </Box>
    );
  }

  // Zero active outages -> slim green All Clear bar
  if (outages.length === 0) {
    return (
      <Box
        component={previewMode ? 'div' : 'section'}
        aria-label="Active Outage News Flash"
        role="status"
        sx={{
          bgcolor: '#15803D',
          color: '#FFFFFF',
          borderBottom: previewMode ? 'none' : `2.5px solid ${INK_BLACK}`,
          border: previewMode ? `2px solid ${INK_BLACK}` : undefined,
          borderRadius: previewMode ? 2.5 : 0,
        }}
      >
        <Container
          maxWidth={previewMode ? false : 'lg'}
          sx={{
            py: 1,
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 1.5,
          }}
        >
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, flexWrap: 'wrap', minWidth: 0 }}>
            <Box
              component="span"
              sx={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 0.6,
                px: 1.1,
                py: 0.3,
                borderRadius: 1.5,
                bgcolor: '#BBF7D0',
                color: INK_BLACK,
                border: `1.5px solid ${INK_BLACK}`,
                boxShadow: `2px 2px 0px ${INK_BLACK}`,
                fontSize: '0.75rem',
                fontWeight: 800,
                letterSpacing: '0.02em',
                whiteSpace: 'nowrap',
                flexShrink: 0,
              }}
            >
              <CheckCircleRounded sx={{ fontSize: 15, color: '#15803D' }} aria-hidden="true" />
              All Clear
            </Box>

            <Typography
              variant="body2"
              sx={{
                color: '#FFFFFF',
                fontWeight: 700,
                fontSize: { xs: '0.84rem', sm: '0.9rem' },
                lineHeight: 1.4,
              }}
            >
              All Clear: No active water or electricity outages currently reported in {wardsLabel}.
              {lastSyncText ? ` (${lastSyncText})` : ''}
            </Typography>
          </Box>

          {isAdmin && !previewMode && onManageBanner && (
            <Button
              size="small"
              variant="contained"
              onClick={onManageBanner}
              startIcon={<EditNoteRounded sx={{ fontSize: 17 }} />}
              sx={{
                minHeight: 32,
                px: 1.5,
                bgcolor: BRUTAL_YELLOW,
                color: INK_BLACK,
                fontSize: '0.78rem',
                whiteSpace: 'nowrap',
                '&:hover': { bgcolor: '#FFE433' },
              }}
            >
              Manage Banner
            </Button>
          )}
        </Container>
      </Box>
    );
  }

  return (
    <Box
      component={previewMode ? 'div' : 'section'}
      aria-label="Active Outage News Flash"
      sx={{
        bgcolor: '#1E1B4B',
        color: '#FFFFFF',
        borderBottom: previewMode ? 'none' : `2.5px solid ${INK_BLACK}`,
        border: previewMode ? `2px solid ${INK_BLACK}` : undefined,
        borderRadius: previewMode ? 2.5 : 0,
      }}
    >
      <Container maxWidth={previewMode ? false : 'lg'} sx={{ py: { xs: 1.5, sm: 2 } }}>
        <Box
          sx={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 1.25,
            mb: 1.5,
          }}
        >
          <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.25, flexWrap: 'wrap' }}>
            <Box
              component="span"
              sx={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 0.75,
                px: 1.25,
                py: 0.4,
                borderRadius: 1.5,
                bgcolor: '#DC2626',
                color: '#FFFFFF',
                border: `1.5px solid ${INK_BLACK}`,
                boxShadow: `2px 2px 0px ${INK_BLACK}`,
                fontFamily: '"Plus Jakarta Sans", system-ui, sans-serif',
                fontSize: '0.75rem',
                fontWeight: 800,
                letterSpacing: '0.03em',
                whiteSpace: 'nowrap',
              }}
            >
              <CampaignRounded sx={{ fontSize: 16 }} aria-hidden="true" />
              ACTIVE OUTAGE NEWS FLASH
            </Box>

            <Typography
              variant="body2"
              sx={{
                color: '#E0E7FF',
                fontWeight: 600,
                fontSize: '0.84rem',
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              {outages.length} {outages.length === 1 ? 'suburb' : 'suburbs'} with active issues in{' '}
              {wardsLabel}
              {lastSyncText ? ` · ${lastSyncText}` : ''}
            </Typography>
          </Box>

          {isAdmin && !previewMode && onManageBanner && (
            <Button
              size="small"
              variant="contained"
              onClick={onManageBanner}
              startIcon={<EditNoteRounded sx={{ fontSize: 17 }} />}
              sx={{
                minHeight: 34,
                px: 1.5,
                bgcolor: BRUTAL_YELLOW,
                color: INK_BLACK,
                fontSize: '0.8rem',
                whiteSpace: 'nowrap',
                '&:hover': { bgcolor: '#FFE433' },
              }}
            >
              Manage Live Banner
            </Button>
          )}
        </Box>

        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: { xs: '1fr', md: 'repeat(2, minmax(0, 1fr))' },
            gap: 1.25,
          }}
        >
          {outages.map((item) => {
            const badge = BADGE_META[item.status];
            const Icon = badge.Icon;
            const timeLabel = formatBannerTimeSAST(item.updatedAt);

            return (
              <Box
                key={item.suburb}
                component={onSelectSuburb && !previewMode ? 'button' : 'div'}
                type={onSelectSuburb && !previewMode ? 'button' : undefined}
                onClick={
                  onSelectSuburb && !previewMode ? () => onSelectSuburb(item.suburb) : undefined
                }
                sx={{
                  width: '100%',
                  textAlign: 'left',
                  px: 1.5,
                  py: 1.15,
                  borderRadius: 2,
                  bgcolor: '#18181B',
                  color: '#FFFFFF',
                  border: '2px solid #0F0F14',
                  boxShadow: '3px 3px 0px #0F0F14',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 0.65,
                  cursor: onSelectSuburb && !previewMode ? 'pointer' : 'default',
                  transition: 'transform 120ms ease, border-color 120ms ease',
                  '&:hover':
                    onSelectSuburb && !previewMode
                      ? {
                          transform: 'translate(-1px, -1px)',
                          borderColor: '#38BDF8',
                        }
                      : undefined,
                }}
              >
                <Box
                  sx={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 1,
                    flexWrap: 'wrap',
                  }}
                >
                  <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, flexWrap: 'wrap', minWidth: 0 }}>
                    <Typography
                      component="span"
                      sx={{
                        fontFamily: '"Plus Jakarta Sans", system-ui, sans-serif',
                        fontWeight: 800,
                        fontSize: '0.92rem',
                        color: '#FFFFFF',
                      }}
                    >
                      {item.suburb} ({item.wardCode})
                    </Typography>

                    <Box
                      component="span"
                      sx={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 0.5,
                        px: 1,
                        py: 0.25,
                        borderRadius: 1.25,
                        bgcolor: badge.bg,
                        color: badge.color,
                        border: `1.5px solid ${INK_BLACK}`,
                        fontSize: '0.73rem',
                        fontWeight: 800,
                        whiteSpace: 'nowrap',
                      }}
                    >
                      <Icon sx={{ fontSize: 13 }} aria-hidden="true" />
                      {badge.label}
                    </Box>
                  </Box>

                  <Typography
                    component="time"
                    dateTime={item.updatedAt}
                    sx={{
                      color: '#CBD5E1',
                      fontSize: '0.75rem',
                      fontWeight: 600,
                      fontVariantNumeric: 'tabular-nums',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    Updated {timeLabel}
                    {item.source === 'admin' ? ' · Admin' : ''}
                  </Typography>
                </Box>

                <Typography
                  variant="body2"
                  sx={{
                    color: '#F1F5F9',
                    fontSize: '0.84rem',
                    lineHeight: 1.4,
                    fontWeight: 500,
                  }}
                >
                  {item.message}
                </Typography>
              </Box>
            );
          })}
        </Box>
      </Container>
    </Box>
  );
}
