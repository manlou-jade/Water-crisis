import Box from '@mui/material/Box';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Grid from '@mui/material/Grid';
import Typography from '@mui/material/Typography';
import type { MentionCount } from '../types/water';

interface TopMentionsProps {
  streets: MentionCount[];
  infrastructure: MentionCount[];
  onFilterByTerm: (term: string) => void;
}

function MentionColumn({
  title,
  subtitle,
  items,
  emptyText,
  onSelectTerm,
}: {
  title: string;
  subtitle: string;
  items: MentionCount[];
  emptyText: string;
  onSelectTerm?: (term: string) => void;
}) {
  const maxCount = Math.max(1, ...items.map((i) => i.count));
  const interactive = Boolean(onSelectTerm);

  return (
    <Card sx={{ height: '100%' }}>
      <CardContent sx={{ p: { xs: 2.25, sm: 3 } }}>
        <Typography variant="h6" sx={{ color: 'text.primary' }}>
          {title}
        </Typography>
        <Typography variant="body2" sx={{ color: 'text.secondary', mt: 0.25, mb: 2.5 }}>
          {subtitle}
        </Typography>

        {items.length === 0 ? (
          <Typography variant="body2" sx={{ py: 4, textAlign: 'center', color: 'text.secondary' }}>
            {emptyText}
          </Typography>
        ) : (
          <Box
            component="ol"
            sx={{ listStyle: 'none', p: 0, m: 0, display: 'flex', flexDirection: 'column', gap: 1 }}
          >
            {items.map((item, idx) => {
              const pct = Math.max(6, Math.round((item.count / maxCount) * 100));
              return (
                <Box component="li" key={item.name}>
                  <Box
                    component={interactive ? 'button' : 'div'}
                    type={interactive ? 'button' : undefined}
                    onClick={interactive && onSelectTerm ? () => onSelectTerm(item.name) : undefined}
                    title={interactive ? `Filter official alerts by "${item.name}"` : undefined}
                    sx={{
                      position: 'relative',
                      width: '100%',
                      minHeight: 42,
                      px: 1.5,
                      py: 1,
                      borderRadius: 2,
                      border: '2px solid #0F0F14',
                      bgcolor: '#FFFFFF',
                      overflow: 'hidden',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 1.5,
                      textAlign: 'left',
                      cursor: interactive ? 'pointer' : 'default',
                      transition: 'transform 120ms ease, box-shadow 120ms ease',
                      ...(interactive
                        ? {
                            boxShadow: '2px 2px 0px #0F0F14',
                            '&:hover': {
                              transform: 'translate(-1px, -1px)',
                              boxShadow: '3px 3px 0px #0F0F14',
                            },
                          }
                        : {}),
                    }}
                  >
                    <Box
                      aria-hidden="true"
                      sx={{
                        position: 'absolute',
                        top: 0,
                        bottom: 0,
                        left: 0,
                        width: `${pct}%`,
                        bgcolor: interactive ? '#EDE9FE' : '#DBEAFE',
                        borderRight: '1.5px solid #0F0F14',
                      }}
                    />
                    <Box
                      sx={{
                        position: 'relative',
                        zIndex: 1,
                        display: 'flex',
                        alignItems: 'center',
                        gap: 1.25,
                        minWidth: 0,
                      }}
                    >
                      <Typography
                        variant="caption"
                        sx={{
                          color: 'text.secondary',
                          fontVariantNumeric: 'tabular-nums',
                          width: 18,
                          flexShrink: 0,
                        }}
                      >
                        {idx + 1}.
                      </Typography>
                      <Typography variant="body2" noWrap sx={{ fontWeight: 600, color: 'text.primary' }}>
                        {item.name}
                      </Typography>
                    </Box>
                    <Typography
                      variant="body2"
                      sx={{
                        position: 'relative',
                        zIndex: 1,
                        fontWeight: 700,
                        color: 'text.primary',
                        fontVariantNumeric: 'tabular-nums',
                        flexShrink: 0,
                      }}
                    >
                      {item.count}
                    </Typography>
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

export function TopMentions({ streets, infrastructure, onFilterByTerm }: TopMentionsProps) {
  return (
    <Box component="section" aria-label="Most mentioned streets and infrastructure">
      <Grid container spacing={3}>
        <Grid size={{ xs: 12, md: 6 }}>
          <MentionColumn
            title="Most mentioned streets"
            subtitle="Top 10 streets mentioned across unique SePush reports (deduplicated across suburbs)."
            items={streets}
            emptyText="No street names detected in reports for these filters."
          />
        </Grid>
        <Grid size={{ xs: 12, md: 6 }}>
          <MentionColumn
            title="Most mentioned reservoirs & towers"
            subtitle="Top 10 reservoirs, towers, or substations mentioned. Tap a name to filter Official Alerts."
            items={infrastructure}
            emptyText="No reservoir, tower, or pump station names detected for these filters."
            onSelectTerm={onFilterByTerm}
          />
        </Grid>
      </Grid>
    </Box>
  );
}
