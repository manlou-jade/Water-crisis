import { createTheme } from '@mui/material/styles';

export const minimalTheme = createTheme({
  palette: {
    mode: 'light',
    primary: {
      main: '#0068A8',
      light: '#078DEE',
      dark: '#004B7A',
      contrastText: '#FFFFFF',
    },
    secondary: {
      main: '#0D9488',
      contrastText: '#FFFFFF',
    },
    warning: {
      main: '#B76E00',
      light: '#FFF5CC',
    },
    error: {
      main: '#C2410C',
      light: '#FFE9D5',
    },
    background: {
      default: '#F9FAFB',
      paper: '#FFFFFF',
    },
    text: {
      primary: '#1C252E',
      secondary: '#637381',
    },
    divider: 'rgba(145, 158, 171, 0.2)',
  },
  typography: {
    fontFamily: '"DM Sans", system-ui, -apple-system, sans-serif',
    h1: {
      fontFamily: '"Plus Jakarta Sans", system-ui, sans-serif',
      fontWeight: 700,
    },
    h2: {
      fontFamily: '"Plus Jakarta Sans", system-ui, sans-serif',
      fontWeight: 700,
    },
    h3: {
      fontFamily: '"Plus Jakarta Sans", system-ui, sans-serif',
      fontWeight: 600,
    },
    h4: {
      fontFamily: '"Plus Jakarta Sans", system-ui, sans-serif',
      fontWeight: 700,
    },
    h6: {
      fontFamily: '"Plus Jakarta Sans", system-ui, sans-serif',
      fontWeight: 600,
    },
    button: {
      textTransform: 'none',
      fontWeight: 600,
    },
  },
  shape: {
    borderRadius: 12,
  },
  components: {
    MuiCssBaseline: {
      styleOverrides: {
        body: {
          backgroundColor: '#F9FAFB',
          color: '#1C252E',
        },
      },
    },
    MuiCard: {
      defaultProps: {
        elevation: 0,
      },
      styleOverrides: {
        root: {
          borderRadius: 16,
          backgroundImage: 'none',
          boxShadow:
            '0 0 2px 0 rgba(145, 158, 171, 0.2), 0 12px 24px -4px rgba(145, 158, 171, 0.12)',
        },
      },
    },
    MuiButton: {
      styleOverrides: {
        root: {
          borderRadius: 10,
          textTransform: 'none',
          fontWeight: 600,
          minHeight: 40,
        },
      },
    },
    MuiToggleButton: {
      styleOverrides: {
        root: {
          textTransform: 'none',
          fontWeight: 600,
          borderColor: 'rgba(145, 158, 171, 0.24)',
          color: '#637381',
          '&.Mui-selected': {
            backgroundColor: '#0068A8',
            color: '#FFFFFF',
            '&:hover': {
              backgroundColor: '#00568C',
            },
          },
        },
      },
    },
  },
});
