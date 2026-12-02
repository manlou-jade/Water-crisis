import { useEffect, useMemo, useState } from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Card from '@mui/material/Card';
import CardContent from '@mui/material/CardContent';
import Divider from '@mui/material/Divider';
import IconButton from '@mui/material/IconButton';
import InputAdornment from '@mui/material/InputAdornment';
import TextField from '@mui/material/TextField';
import Typography from '@mui/material/Typography';
import AccountBalanceOutlined from '@mui/icons-material/AccountBalanceOutlined';
import CloseRounded from '@mui/icons-material/CloseRounded';
import SearchRounded from '@mui/icons-material/SearchRounded';
import type { DeduplicatedNote } from '../types/water';
import { formatWardLabel } from '../utils/analytics';
import { formatJHBDateTime } from '../utils/time';

interface LatestNotesFeedProps {
  notes: DeduplicatedNote[];
  searchQuery: string;
  onSearchChange: (q: string) => void;
}

const PAGE_SIZE = 15;

export function LatestNotesFeed({ notes, searchQuery, onSearchChange }: LatestNotesFeedProps) {
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [notes, searchQuery]);

  const filteredNotes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return notes;
    return notes.filter((n) => {
      return (
        n.body.toLowerCase().includes(q) ||
        n.suburbs.some((s) => s.toLowerCase().includes(q)) ||
        n.streets.some((s) => s.toLowerCase().includes(q)) ||
        n.infrastructure.some((s) => s.toLowerCase().includes(q))
      );
    });
  }, [notes, searchQuery]);

  const visibleNotes = filteredNotes.slice(0, visibleCount);
  const remaining = Math.max(0, filteredNotes.length - visibleNotes.length);

  return (
    <Card id="latest-notes" component="section" aria-labelledby="latest-notes-heading">
      <CardContent sx={{ p: { xs: 2.25, sm: 3 } }}>
        <Box
          sx={{
            display: 'flex',
            flexDirection: { xs: 'column', sm: 'row' },
            alignItems: { xs: 'stretch', sm: 'center' },
            justifyContent: 'space-between',
            gap: 2,
            mb: 2.5,
          }}
        >
          <Box>
            <Typography id="latest-notes-heading" variant="h6" sx={{ color: 'text.primary' }}>
              Latest notes
            </Typography>
            <Typography
              variant="body2"
              sx={{ color: 'text.secondary', mt: 0.25, fontVariantNumeric: 'tabular-nums' }}
            >
              Newest first · {filteredNotes.length}{' '}
              {filteredNotes.length === 1 ? 'note' : 'notes'} matching filters
            </Typography>
          </Box>

          <TextField
            size="small"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Search notes, streets, or suburbs..."
            sx={{ width: { xs: '100%', sm: 320 } }}
            slotProps={{
              htmlInput: { 'aria-label': 'Search notes' },
              input: {
                sx: { minHeight: 44, borderRadius: 2.5, bgcolor: '#F9FAFB' },
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchRounded sx={{ color: '#919EAB', fontSize: 20 }} aria-hidden="true" />
                  </InputAdornment>
                ),
                endAdornment: searchQuery ? (
                  <InputAdornment position="end">
                    <IconButton
                      size="small"
                      aria-label="Clear search"
                      onClick={() => onSearchChange('')}
                    >
                      <CloseRounded fontSize="small" />
                    </IconButton>
                  </InputAdornment>
                ) : null,
              },
            }}
          />
        </Box>

        {visibleNotes.length === 0 ? (
          <Typography variant="body2" sx={{ py: 6, textAlign: 'center', color: 'text.secondary' }}>
            {searchQuery
              ? `No notes matched "${searchQuery}".`
              : 'No community notes recorded for the selected filters.'}
          </Typography>
        ) : (
          <Box>
            {visibleNotes.map((note, idx) => {
              const wardText = Array.from(
                new Set(note.wards.map((w) => formatWardLabel(w)))
              ).join(' / ');
              const suburbsText = note.suburbs.join(', ');

              return (
                <Box key={note.key} component="article">
                  {idx > 0 && <Divider />}
                  <Box sx={{ py: 2.25 }}>
                    <Box
                      sx={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        alignItems: 'baseline',
                        justifyContent: 'space-between',
                        gap: 1.5,
                      }}
                    >
                      <Typography variant="body2" sx={{ color: 'text.secondary' }}>
                        <Box component="span" sx={{ fontWeight: 700, color: 'text.primary' }}>
                          {suburbsText}
                        </Box>
                        {wardText ? ` · ${wardText}` : ''}
                        {' · '}
                        <Box
                          component="time"
                          dateTime={note.created}
                          sx={{ fontVariantNumeric: 'tabular-nums' }}
                        >
                          {formatJHBDateTime(note.created)}
                        </Box>
                      </Typography>

                      {note.source_type === 'official_mention' && (
                        <Box
                          component="span"
                          sx={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 0.75,
                            px: 1.25,
                            py: 0.35,
                            borderRadius: 1.5,
                            border: '1px solid #B6DCF2',
                            bgcolor: '#E6F2FA',
                            color: '#004B7A',
                            whiteSpace: 'nowrap',
                          }}
                        >
                          <AccountBalanceOutlined sx={{ fontSize: 14 }} aria-hidden="true" />
                          <Typography
                            component="span"
                            variant="caption"
                            sx={{ fontWeight: 600, color: 'inherit' }}
                          >
                            Official mention
                          </Typography>
                        </Box>
                      )}
                    </Box>

                    <Typography
                      variant="body1"
                      sx={{
                        mt: 1,
                        fontSize: '0.9375rem',
                        lineHeight: 1.6,
                        color: 'text.primary',
                        whiteSpace: 'pre-line',
                        wordBreak: 'break-word',
                      }}
                    >
                      {note.body}
                    </Typography>

                    {(note.streets.length > 0 || note.infrastructure.length > 0) && (
                      <Typography
                        variant="caption"
                        sx={{ display: 'block', mt: 1, color: 'text.secondary' }}
                      >
                        {[
                          note.streets.length > 0 ? `Streets: ${note.streets.join(', ')}` : '',
                          note.infrastructure.length > 0
                            ? `Infrastructure: ${note.infrastructure.join(', ')}`
                            : '',
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </Typography>
                    )}
                  </Box>
                </Box>
              );
            })}
          </Box>
        )}

        {remaining > 0 && (
          <>
            <Divider sx={{ my: 2 }} />
            <Box
              sx={{
                display: 'flex',
                flexDirection: { xs: 'column', sm: 'row' },
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 2,
              }}
            >
              <Typography
                variant="caption"
                sx={{ color: 'text.secondary', fontVariantNumeric: 'tabular-nums' }}
              >
                Showing {visibleNotes.length} of {filteredNotes.length} notes
              </Typography>
              <Button
                variant="outlined"
                onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
                sx={{ width: { xs: '100%', sm: 'auto' }, minHeight: 44, px: 3 }}
              >
                Load more ({Math.min(PAGE_SIZE, remaining)} more)
              </Button>
            </Box>
          </>
        )}
      </CardContent>
    </Card>
  );
}
