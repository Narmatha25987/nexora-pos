import { useState } from 'react';
import { Box, ButtonBase, Stack, Tooltip, Typography } from '@mui/material';
import MenuIcon from '@mui/icons-material/Menu';
import PointOfSaleIcon from '@mui/icons-material/PointOfSale';
import MenuBookIcon from '@mui/icons-material/MenuBook';
import EggIcon from '@mui/icons-material/Egg';
import BakeryDiningIcon from '@mui/icons-material/BakeryDining';
import BarChartIcon from '@mui/icons-material/BarChart';
import SettingsIcon from '@mui/icons-material/Settings';
import App from './App.jsx';
import IngredientsPage from './pages/IngredientsPage.jsx';
import RecipesPage from './pages/RecipesPage.jsx';

const ITEMS = [
  ['pos', 'POS', <PointOfSaleIcon />], ['recipes', 'Recipes', <MenuBookIcon />], ['ingredients', 'Ingredients', <EggIcon />],
  ['products', 'Products', <BakeryDiningIcon />, true], ['reports', 'Reports', <BarChartIcon />, true], ['settings', 'Settings', <SettingsIcon />, true],
];

export default function Shell() {
  const [page, setPage] = useState('pos');
  const [open, setOpen] = useState(false);

  const item = (key, label, icon, onClick, { selected, disabled } = {}) => (
    <Tooltip key={key} title={open ? '' : `${label}${disabled ? ' (coming later)' : ''}`} placement="right">
      <span>
        <ButtonBase
          aria-label={label} disabled={disabled} onClick={onClick}
          sx={{
            width: '100%', height: 52, px: 2, gap: 1.5, justifyContent: open ? 'flex-start' : 'center', borderRadius: 2,
            color: '#fff', bgcolor: selected ? 'primary.main' : 'transparent', opacity: disabled ? 0.4 : 1,
          }}
        >
          {icon}{open && <Typography fontWeight={700}>{label}</Typography>}
        </ButtonBase>
      </span>
    </Tooltip>
  );

  return (
    <Box sx={{ display: 'flex', height: '100dvh' }}>
      <Stack component="nav" spacing={0.5} sx={{ width: open ? 190 : 64, flexShrink: 0, bgcolor: 'secondary.main', p: 0.75, overflowY: 'auto' }}>
        {item('toggle', open ? 'Close menu' : 'Open menu', <MenuIcon />, () => setOpen(!open))}
        {ITEMS.map(([key, label, icon, disabled]) => item(key, label, icon, () => setPage(key), { selected: page === key, disabled }))}
      </Stack>
      <Box sx={{ flex: 1, minWidth: 0, minHeight: 0 }}>
        <Box sx={{ height: '100%', display: page === 'pos' ? 'block' : 'none' }}><App active={page === 'pos'} /></Box>
        {page === 'ingredients' && <IngredientsPage />}
        {page === 'recipes' && <RecipesPage />}
      </Box>
    </Box>
  );
}
