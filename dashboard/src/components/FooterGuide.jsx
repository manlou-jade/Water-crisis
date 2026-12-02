import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Container from '@mui/material/Container';
import Divider from '@mui/material/Divider';
import Grid from '@mui/material/Grid';
import Link from '@mui/material/Link';
import Typography from '@mui/material/Typography';
import DownloadRounded from '@mui/icons-material/DownloadRounded';
import OpenInNewRounded from '@mui/icons-material/OpenInNewRounded';
import TableViewOutlined from '@mui/icons-material/TableViewOutlined';
import { NOTES_CSV_URL, RUNS_CSV_URL, SHEET_URL } from '../config';
import { HealthBadge } from './HealthBadge';

export function FooterGuide() {
  const hasSheetUrl = Boolean(SHEET_URL && SHEET_URL.trim() !== '');

  return (
    <Box
      component="footer"
      sx={{
        mt: 5,
        bgcolor: '#FFFFFF',
        borderTop: '1px solid rgba(145, 158, 171, 0.2)',
      }}
    >
      <Container maxWidth="lg" sx={{ py: 5 }}>
        <Grid container spacing={4}>
          <Grid size={{ xs: 12, md: 4 }}>
            <Typography variant="subtitle2" sx={{ fontWeight: 700, color: 'text.primary' }}>
              How to read this dashboard
            </Typography>
            <Typography variant="body2" sx={{ mt: 1, color: 'text.secondary', lineHeight: 1.6 }}>
              All times are shown in South African Standard Time (Africa/Johannesburg). When a
              single community note is posted across neighbouring suburbs, it is counted once per
              suburb in the suburb ranking, and counted once overall in ward totals and the notes
              feed.
            </Typography>
          </Grid>

          <Grid size={{ xs: 12, md: 4 }}>
            <Typography variant="subtitle2" sx={{ fontWeight: 700, color: 'text.primary' }}>
              Wards 54 &amp; 55 boundary suburbs
            </Typography>
            <Typography variant="body2" sx={{ mt: 1, color: 'text.secondary', lineHeight: 1.6 }}>
              Suburbs that span both wards (Winchester Hills and Xavier Reef) appear under both the
              Ward 54 and Ward 55 filters. Recurring hotspots highlight suburbs with water-supply
              notes in at least 3 of the last 4 weeks.
            </Typography>
          </Grid>

          <Grid size={{ xs: 12, md: 4 }}>
            <Typography variant="subtitle2" sx={{ fontWeight: 700, color: 'text.primary' }}>
              Suburb status labels
            </Typography>
            <Box sx={{ mt: 1.25, display: 'flex', flexWrap: 'wrap', gap: 1 }}>
              <HealthBadge health="HEALTHY" />
              <HealthBadge health="DEGRADED" />
              <HealthBadge health="CRITICAL" />
              <HealthBadge health="UNKNOWN" />
            </Box>
            <Typography variant="caption" sx={{ display: 'block', mt: 1.25, color: 'text.secondary' }}>
              Status comes from the most recent daily check for each suburb.
            </Typography>
          </Grid>
        </Grid>

        <Divider sx={{ my: 4 }} />

        {/* Raw data section */}
        <Box component="section" aria-labelledby="raw-data-heading">
          <Typography
            id="raw-data-heading"
            variant="subtitle2"
            sx={{ fontWeight: 700, color: 'text.primary' }}
          >
            Raw data
          </Typography>
          <Box
            sx={{
              mt: 1.5,
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              gap: 2,
            }}
          >
            {hasSheetUrl && (
              <Button
                variant="outlined"
                color="primary"
                href={SHEET_URL}
                target="_blank"
                rel="noopener noreferrer"
                startIcon={<TableViewOutlined />}
                endIcon={<OpenInNewRounded sx={{ fontSize: 16 }} />}
                sx={{ minHeight: 44 }}
              >
                Open raw data in Google Sheets (opens in a new tab)
              </Button>
            )}

            <Link
              href={NOTES_CSV_URL}
              download="notes.csv"
              target="_blank"
              rel="noopener noreferrer"
              underline="hover"
              sx={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 0.75,
                minHeight: 44,
                px: 1,
                fontSize: '0.875rem',
                fontWeight: 600,
                color: 'primary.main',
              }}
            >
              <DownloadRounded sx={{ fontSize: 18 }} aria-hidden="true" />
              <span>Download CSV (notes.csv)</span>
            </Link>

            <Link
              href={RUNS_CSV_URL}
              download="runs.csv"
              target="_blank"
              rel="noopener noreferrer"
              underline="hover"
              sx={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 0.75,
                minHeight: 44,
                px: 1,
                fontSize: '0.875rem',
                fontWeight: 600,
                color: 'primary.main',
              }}
            >
              <DownloadRounded sx={{ fontSize: 18 }} aria-hidden="true" />
              <span>Download CSV (runs.csv)</span>
            </Link>
          </Box>
        </Box>

        <Divider sx={{ my: 4 }} />

        <Typography variant="body2" sx={{ fontWeight: 500, color: 'text.primary', lineHeight: 1.6 }}>
          Counts come from community-sourced reports and notes. They show what people reported, not
          confirmed outages. Street and reservoir names are detected automatically and may contain
          errors.
        </Typography>
      </Container>
    </Box>
  );
}
