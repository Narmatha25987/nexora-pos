import { createTheme } from '@mui/material/styles';

export default createTheme({
  palette: {
    primary: { main: '#E8701A', contrastText: '#fff' },
    secondary: { main: '#5A3418', contrastText: '#fff' },
    background: { default: '#F6F1EC', paper: '#fff' },
    text: { primary: '#2E1C0F' },
  },
  shape: { borderRadius: 10 },
  typography: { fontFamily: 'Quicksand, "Segoe UI", sans-serif', button: { textTransform: 'none', fontWeight: 700 } },
});
