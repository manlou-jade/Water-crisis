import { useState, type ReactNode } from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Collapse from '@mui/material/Collapse';
import Divider from '@mui/material/Divider';
import Grid from '@mui/material/Grid';
import Typography from '@mui/material/Typography';
import WaterDropOutlined from '@mui/icons-material/WaterDropOutlined';
import LocationCityOutlined from '@mui/icons-material/LocationCityOutlined';
import ReportProblemOutlined from '@mui/icons-material/ReportProblemOutlined';
import CampaignOutlined from '@mui/icons-material/CampaignOutlined';
import ExpandMoreRounded from '@mui/icons-material/ExpandMoreRounded';
import ExpandLessRounded from '@mui/icons-material/ExpandLessRounded';
import type { SuburbStatus, SummaryStats } from '../types/water';
import { formatWardLabel } from '../utils/analytics';
import { formatJHBShortDateTime } from '../utils/time';
import { HealthBadge } from './HealthBadge';

interface SummaryCardsProps {
  stats: SummaryStats;
  statuses: SuburbStatus[];
  supplyOnly: boolean;
  selectedSuburb: string;
  onSelectSuburb: (suburb: string) => void;
}

function StatCard({
  title,
  value,
  subtitle,
  Icon,
  iconBg,
  iconColor,
  action,
}: {
  title: string;
  value: string | number;
  subtitle: string;
  Icon: typeof WaterDropOutlined;
  iconBg: string;
  iconColor: string;
  action?: ReactNode;
}) {
  return (
    <Card sx={{ height: '100%' }}>
      <CardContent
        sx={{
          p: { xs: 2, sm: 2.5 },
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
        }}
      >
        <Box
          sx={{
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            gap: 1.5,
          }}
        >
          <Box sx={{ minWidth: 0 }}>
            <Typography variant="body2" sx={{ color: 'text.secondary', fontWeight: 700 }}>
              {title}
            </Typography>
            <Typography
              variant="h4"
              sx={{
                mt: 1,
                fontWeight: 800,
                fontVariantNumeric: 'tabular-nums',
                color: '#0F0F14',
                fontSize: { xs: '1.625rem', sm: '2rem' },
              }}
            >
              {value}
            </Typography>
          </Box>
          <Box
            sx={{
              width: 44,
              height: 44,
              borderRadius: 2,
              bgcolor: iconBg,
              color: iconColor,
              border: '2px solid #0F0F14',
              boxShadow: '2px 2px 0px #0F0F14',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <Icon sx={{ fontSize: 22 }} aria-hidden="true" />
          </Box>
        </Box>

        <Box
          sx={{
            mt: 1.5,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 1,
          }}
        >
          <Typography
            variant="caption"
            sx={{ color: 'text.secondary', fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}
          >
            {subtitle}
          </Typography>
          {action}
        </Box>
      </CardContent>
    </Card>
  );
}

export function SummaryCards({
  stats,
  statuses,
  supplyOnly,
  selectedSuburb,
  onSelectSuburb,
}: SummaryCardsProps) {
  const [showStatusList, setShowStatusList] = useState(false);
  const attentionCount = stats.degradedOrCriticalCount;

  return (
    <Box component="section" aria-label="Summary metrics">
      <Grid container spacing={2.5}>
        <Grid size={{ xs: 6, lg: 3 }}>
          <StatCard
            title={supplyOnly ? 'Supply outage reports' : 'All area reports'}
            value={supplyOnly ? stats.supplyNotesCount : stats.matchingNotesCount}
            subtitle={
              supplyOnly
                ? 'SePush reports (no water / pressure)'
                : `${stats.supplyNotesCount} water-supply related`
            }
            Icon={WaterDropOutlined}
            iconBg="#DBEAFE"
            iconColor="#2563EB"
          />
        </Grid>

        <Grid size={{ xs: 6, lg: 3 }}>
          <StatCard
            title="Affected suburbs"
            value={stats.suburbsWithNotesCount}
            subtitle={
              stats.totalTrackedSuburbs > 0
                ? `Out of ${stats.totalTrackedSuburbs} tracked`
                : 'At least 1 report in period'
            }
            Icon={LocationCityOutlined}
            iconBg="#EDE9FE"
            iconColor="#6D28D9"
          />
        </Grid>

        <Grid size={{ xs: 6, lg: 3 }}>
          <StatCard
            title="Degraded or critical"
            value={attentionCount}
            subtitle="Latest suburb status"
            Icon={ReportProblemOutlined}
            iconBg={attentionCount > 0 ? '#FEE2E2' : '#DCFCE7'}
            iconColor={attentionCount > 0 ? '#DC2626' : '#15803D'}
            action={
              statuses.length > 0 ? (
                <Button
                  size="small"
                  variant="outlined"
                  onClick={() => setShowStatusList((v) => !v)}
                  endIcon={showStatusList ? <ExpandLessRounded /> : <ExpandMoreRounded />}
                  sx={{ minHeight: 30, px: 1, fontSize: '0.75rem', whiteSpace: 'nowrap' }}
                >
                  {showStatusList ? 'Hide' : 'View'}
                </Button>
              ) : null
            }
          />
        </Grid>

        <Grid size={{ xs: 6, lg: 3 }}>
          <StatCard
            title="Official mention share"
            value={stats.officialMentionShare !== null ? `${stats.officialMentionShare}%` : '—'}
            subtitle={
              stats.matchingNotesCount > 0
                ? `${stats.officialMentionCount} of ${stats.matchingNotesCount} reports`
                : 'No reports in period'
            }
            Icon={CampaignOutlined}
            iconBg="#FFD600"
            iconColor="#0F0F14"
          />
        </Grid>
      </Grid>

      <Collapse in={showStatusList && statuses.length > 0}>
        <Card sx={{ mt: 2.5 }}>
          <Box
            sx={{
              px: { xs: 2, sm: 3 },
              py: 2,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 2,
            }}
          >
            <Box>
              <Typography variant="subtitle2" sx={{ fontWeight: 800 }}>
                Current suburb status (latest daily check)
              </Typography>
              <Typography variant="caption" sx={{ color: 'text.secondary' }}>
                Tap a suburb to filter the dashboard to that area.
              </Typography>
            </Box>
            <Button
              size="small"
              variant="outlined"
              onClick={() => setShowStatusList(false)}
              sx={{ minHeight: 36 }}
            >
              Close
            </Button>
          </Box>
          <Divider />
          <Grid container>
            {statuses.map((s) => {
              const isSelected = selectedSuburb === s.suburb;
              return (
                <Grid
                  key={s.suburb}
                  size={{ xs: 12, md: 6 }}
                  sx={{ borderBottom: '1.5px solid rgba(15, 15, 20, 0.16)' }}
                >
                  <Box
                    component="button"
                    type="button"
                    onClick={() => onSelectSuburb(isSelected ? 'all' : s.suburb)}
                    sx={{
                      width: '100%',
                      textAlign: 'left',
                      px: { xs: 2, sm: 3 },
                      py: 1.5,
                      minHeight: 56,
                      border: 0,
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 2,
                      bgcolor: isSelected ? '#EDE9FE' : 'transparent',
                      '&:hover': {
                        bgcolor: isSelected ? '#DDD6FE' : '#F5F4F8',
                      },
                    }}
                  >
                    <Box sx={{ minWidth: 0 }}>
                      <Typography variant="body2" sx={{ fontWeight: 600, color: 'text.primary' }}>
                        {s.suburb}
                      </Typography>
                      <Typography
                        variant="caption"
                        sx={{
                          color: 'text.secondary',
                          display: 'block',
                          fontVariantNumeric: 'tabular-nums',
                        }}
                      >
                        {formatWardLabel(s.ward)}
                        {s.current_reports !== null
                          ? ` · ${s.current_reports} active ${
                              s.current_reports === 1 ? 'report' : 'reports'
                            }`
                          : ''}
                        {` · ${formatJHBShortDateTime(s.fetched_at)}`}
                      </Typography>
                    </Box>
                    <HealthBadge health={s.health} />
                  </Box>
                </Grid>
              );
            })}
          </Grid>
        </Card>
      </Collapse>
    </Box>
  );
}
