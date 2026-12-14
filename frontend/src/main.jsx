import React from 'react';
import ReactDOM from 'react-dom/client';
import { CssBaseline, GlobalStyles, ThemeProvider } from '@mui/material';
import Shell from './Shell.jsx';
import theme from './theme.js';

ReactDOM.createRoot(document.getElementById('root')).render(
  <ThemeProvider theme={theme}>
    <CssBaseline />
    <GlobalStyles styles={{ '#ticket': { display: 'none' }, '@media print': { 'body > *:not(#ticket)': { display: 'none !important' }, '#ticket': { display: 'block', width: '72mm', color: '#000' } } }} />
    <Shell />
  </ThemeProvider>,
);
