import { createTheme } from '@mui/material/styles';

export const INK_BLACK = '#0F0F14';
export const MANLOU_BLUE = '#2563EB';
export const MANLOU_VIOLET = '#6D28D9';
export const MANLOU_VIOLET_DARK = '#5B21B6';
export const MANLOU_CYAN = '#38BDF8';
export const MANLOU_LAVENDER = '#EDE9FE';
export const MANLOU_SKY = '#DBEAFE';
export const BRUTAL_YELLOW = '#FFD600';
export const BRUTAL_CANVAS = '#F5F4F8';

export const minimalTheme = createTheme({
  palette: {
    mode: 'light',
    primary: {
      main: MANLOU_VIOLET,
      light: '#8B5CF6',
      dark: MANLOU_VIOLET_DARK,
      contrastText: '#FFFFFF',
    },
    secondary: {
      main: MANLOU_BLUE,
      light: MANLOU_CYAN,
      dark: '#1D4ED8',
      contrastText: '#FFFFFF',
    },
    warning: {
      main: '#B45309',
      light: '#FEF3C7',
    },
    error: {
      main: '#DC2626',
      light: '#FEE2E2',
    },
    background: {
      default: BRUTAL_CANVAS,
      paper: '#FFFFFF',
    },
    text: {
      primary: INK_BLACK,
      secondary: '#3F3F46',
    },
    divider: INK_BLACK,
  },
  typography: {
    fontFamily: '"DM Sans", system-ui, -apple-system, sans-serif',
    h1: {
      fontFamily: '"Plus Jakarta Sans", system-ui, sans-serif',
      fontWeight: 800,
      letterSpacing: '-0.025em',
    },
    h2: {
      fontFamily: '"Plus Jakarta Sans", system-ui, sans-serif',
      fontWeight: 800,
      letterSpacing: '-0.02em',
    },
    h3: {
      fontFamily: '"Plus Jakarta Sans", system-ui, sans-serif',
      fontWeight: 700,
      letterSpacing: '-0.015em',
    },
    h4: {
      fontFamily: '"Plus Jakarta Sans", system-ui, sans-serif',
      fontWeight: 800,
      letterSpacing: '-0.02em',
    },
    h6: {
      fontFamily: '"Plus Jakarta Sans", system-ui, sans-serif',
      fontWeight: 800,
      letterSpacing: '-0.015em',
    },
    subtitle1: {
      fontFamily: '"Plus Jakarta Sans", system-ui, sans-serif',
      fontWeight: 700,
    },
    subtitle2: {
      fontFamily: '"Plus Jakarta Sans", system-ui, sans-serif',
      fontWeight: 700,
    },
    button: {
      textTransform: 'none',
      fontWeight: 700,
    },
  },
  shape: {
    borderRadius: 10,
  },
  components: {
    MuiCssBaseline: {
      styleOverrides: {
        body: {
          backgroundColor: BRUTAL_CANVAS,
          color: INK_BLACK,
        },
      },
    },
    MuiCard: {
      defaultProps: {
        elevation: 0,
      },
      styleOverrides: {
        root: {
          borderRadius: 12,
          backgroundColor: '#FFFFFF',
          backgroundImage: 'none',
          border: `2px solid ${INK_BLACK}`,
          boxShadow: `5px 5px 0px ${INK_BLACK}`,
        },
      },
    },
    MuiPaper: {
      styleOverrides: {
        root: {
          backgroundImage: 'none',
        },
      },
    },
    MuiDialog: {
      styleOverrides: {
        paper: {
          borderRadius: 14,
          border: `2.5px solid ${INK_BLACK}`,
          boxShadow: `8px 8px 0px ${INK_BLACK}`,
        },
      },
    },
    MuiDivider: {
      styleOverrides: {
        root: {
          borderColor: INK_BLACK,
          borderBottomWidth: 1.5,
        },
      },
    },
    MuiButton: {
      defaultProps: {
        disableElevation: true,
      },
      styleOverrides: {
        root: {
          borderRadius: 10,
          textTransform: 'none',
          fontWeight: 700,
          minHeight: 40,
          transition: 'transform 120ms ease, box-shadow 120ms ease, background-color 120ms ease',
        },
        contained: {
          border: `2px solid ${INK_BLACK}`,
          boxShadow: `3px 3px 0px ${INK_BLACK}`,
          '&:hover': {
            transform: 'translate(-1px, -1px)',
            boxShadow: `4px 4px 0px ${INK_BLACK}`,
          },
          '&:active': {
            transform: 'translate(2px, 2px)',
            boxShadow: `1px 1px 0px ${INK_BLACK}`,
          },
          '&.Mui-disabled': {
            borderColor: '#9CA3AF',
            boxShadow: 'none',
          },
        },
        outlined: {
          border: `2px solid ${INK_BLACK}`,
          backgroundColor: '#FFFFFF',
          color: INK_BLACK,
          boxShadow: `3px 3px 0px ${INK_BLACK}`,
          '&:hover': {
            border: `2px solid ${INK_BLACK}`,
            backgroundColor: MANLOU_LAVENDER,
            transform: 'translate(-1px, -1px)',
            boxShadow: `4px 4px 0px ${INK_BLACK}`,
          },
          '&:active': {
            transform: 'translate(2px, 2px)',
            boxShadow: `1px 1px 0px ${INK_BLACK}`,
          },
          '&.Mui-disabled': {
            borderColor: '#9CA3AF',
            boxShadow: 'none',
          },
        },
        text: {
          '&:hover': {
            backgroundColor: MANLOU_LAVENDER,
          },
        },
      },
    },
    MuiToggleButtonGroup: {
      styleOverrides: {
        root: {
          backgroundColor: '#FFFFFF',
          borderRadius: 10,
          boxShadow: `2px 2px 0px ${INK_BLACK}`,
        },
        grouped: {
          border: `2px solid ${INK_BLACK} !important`,
          '&:not(:first-of-type)': {
            marginLeft: '-2px',
          },
        },
      },
    },
    MuiToggleButton: {
      styleOverrides: {
        root: {
          textTransform: 'none',
          fontWeight: 700,
          color: INK_BLACK,
          backgroundColor: '#FFFFFF',
          '&:hover': {
            backgroundColor: MANLOU_LAVENDER,
          },
          '&.Mui-selected': {
            backgroundColor: MANLOU_VIOLET,
            color: '#FFFFFF',
            '&:hover': {
              backgroundColor: MANLOU_VIOLET_DARK,
            },
          },
        },
      },
    },
    MuiOutlinedInput: {
      styleOverrides: {
        root: {
          borderRadius: 10,
          backgroundColor: '#FFFFFF',
          '& .MuiOutlinedInput-notchedOutline': {
            borderColor: INK_BLACK,
            borderWidth: 2,
          },
          '&:hover .MuiOutlinedInput-notchedOutline': {
            borderColor: INK_BLACK,
          },
          '&.Mui-focused .MuiOutlinedInput-notchedOutline': {
            borderColor: MANLOU_BLUE,
            borderWidth: 2,
          },
        },
      },
    },
    MuiChip: {
      styleOverrides: {
        root: {
          fontWeight: 700,
          borderRadius: 8,
          border: `1.5px solid ${INK_BLACK}`,
        },
      },
    },
    MuiAlert: {
      styleOverrides: {
        root: {
          borderRadius: 10,
          border: `2px solid ${INK_BLACK}`,
          boxShadow: `3px 3px 0px ${INK_BLACK}`,
          fontWeight: 500,
        },
      },
    },
    MuiTableCell: {
      styleOverrides: {
        root: {
          borderBottom: `1.5px solid rgba(15, 15, 20, 0.2)`,
        },
        head: {
          borderBottom: `2px solid ${INK_BLACK}`,
          color: INK_BLACK,
          fontWeight: 800,
        },
      },
    },
  },
});
