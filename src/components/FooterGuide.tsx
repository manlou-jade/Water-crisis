import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Container from '@mui/material/Container';
import Divider from '@mui/material/Divider';
import Grid from '@mui/material/Grid';
import Link from '@mui/material/Link';
import Typography from '@mui/material/Typography';
import OpenInNewRounded from '@mui/icons-material/OpenInNewRounded';
import TableViewOutlined from '@mui/icons-material/TableViewOutlined';
import { SHEET_URL } from '../config.js';
import { INK_BLACK, MANLOU_BLUE, MANLOU_VIOLET } from '../theme';
import { HealthBadge } from './HealthBadge';

interface FooterGuideProps {
  isAdmin?: boolean;
  showReadingGuide?: boolean;
}

const MANLOU_LOGO_SRC = '/assets/aistudio/image_cda966dd.png';

export function FooterGuide({ isAdmin = false, showReadingGuide = true }: FooterGuideProps) {
  const sheetUrl: string = SHEET_URL;
  const hasSheetUrl = sheetUrl.trim().length > 0;

  return (
    <Box
      component="footer"
      sx={{
        mt: 5,
        bgcolor: '#FFFFFF',
        borderTop: `2.5px solid ${INK_BLACK}`,
      }}
    >
      <Container maxWidth="lg" sx={{ py: 5 }}>
        {showReadingGuide && (
          <Grid container spacing={4}>
            <Grid size={{ xs: 12, md: 4 }}>
              <Typography variant="subtitle2" sx={{ fontWeight: 800, color: INK_BLACK }}>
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
              <Typography variant="subtitle2" sx={{ fontWeight: 800, color: INK_BLACK }}>
                Wards 54 &amp; 55 boundary suburbs
              </Typography>
              <Typography variant="body2" sx={{ mt: 1, color: 'text.secondary', lineHeight: 1.6 }}>
                Suburbs that span both wards (Winchester Hills and Xavier Reef) appear under both
                the Ward 54 and Ward 55 filters. Recurring hotspots highlight suburbs with
                water-supply notes in at least 3 of the last 4 weeks.
              </Typography>
            </Grid>

            <Grid size={{ xs: 12, md: 4 }}>
              <Typography variant="subtitle2" sx={{ fontWeight: 800, color: INK_BLACK }}>
                Suburb status labels
              </Typography>
              <Box sx={{ mt: 1.25, display: 'flex', flexWrap: 'wrap', gap: 1 }}>
                <HealthBadge health="HEALTHY" />
                <HealthBadge health="DEGRADED" />
                <HealthBadge health="CRITICAL" />
                <HealthBadge health="UNKNOWN" />
              </Box>
              <Typography
                variant="caption"
                sx={{ display: 'block', mt: 1.25, color: 'text.secondary' }}
              >
                Status comes from the most recent daily check for each suburb.
              </Typography>
            </Grid>
          </Grid>
        )}

        {isAdmin && hasSheetUrl && (
          <>
            {showReadingGuide && <Divider sx={{ my: 4 }} />}

            <Box component="section" aria-labelledby="raw-data-heading">
              <Typography
                id="raw-data-heading"
                variant="subtitle2"
                sx={{ fontWeight: 800, color: INK_BLACK }}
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
                <Button
                  variant="outlined"
                  href={SHEET_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  startIcon={<TableViewOutlined />}
                  endIcon={<OpenInNewRounded sx={{ fontSize: 16 }} />}
                  sx={{ minHeight: 44 }}
                >
                  Open raw data in Google Sheets (opens in a new tab)
                </Button>
              </Box>
            </Box>
          </>
        )}

        {(showReadingGuide || (isAdmin && hasSheetUrl)) && <Divider sx={{ my: 4 }} />}

        <Typography variant="body2" sx={{ fontWeight: 600, color: INK_BLACK, lineHeight: 1.6 }}>
          Counts come from community-sourced reports and notes. They show what people reported, not
          confirmed outages. Street and reservoir names are detected automatically and may contain
          errors.
        </Typography>

        <Typography variant="body2" sx={{ mt: 1.5, color: 'text.secondary', lineHeight: 1.6 }}>
          Need more information or want data updated or removed on this dashboard? Email{' '}
          <Link
            href="mailto:grow@manlou.co.za"
            underline="always"
            sx={{ fontWeight: 700, color: MANLOU_VIOLET }}
          >
            grow@manlou.co.za
          </Link>
          .
        </Typography>

        <Box
          sx={{
            mt: 2.5,
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: 1.25,
          }}
        >
          <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 600 }}>
            Built by
          </Typography>
          <Link
            href="https://manlou.co.za"
            target="_blank"
            rel="noopener noreferrer"
            underline="none"
            sx={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 1,
              px: 1.25,
              py: 0.5,
              borderRadius: 2,
              border: `2px solid ${INK_BLACK}`,
              bgcolor: '#FFFFFF',
              boxShadow: `2px 2px 0px ${INK_BLACK}`,
              color: MANLOU_BLUE,
              fontWeight: 800,
              fontSize: '0.75rem',
              '&:hover': {
                bgcolor: '#EDE9FE',
              },
            }}
          >
            <Box
              component="img"
              src={MANLOU_LOGO_SRC}
              alt="Manlou"
              referrerPolicy="no-referrer"
              sx={{ height: 18, width: 'auto', display: 'block', objectFit: 'contain' }}
            />
            <span>Manlou.co.za</span>
          </Link>
        </Box>
      </Container>
    </Box>
  );
}
