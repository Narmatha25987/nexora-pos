import { useEffect, useState } from 'react';
import {
  Alert, Box, Button, Checkbox, CircularProgress, Chip, FormControlLabel, IconButton, InputAdornment, Link, Stack, TextField, Typography,
} from '@mui/material';
import { alpha, darken, lighten } from '@mui/material/styles';
import PersonOutlineIcon from '@mui/icons-material/PersonOutline';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import Visibility from '@mui/icons-material/Visibility';
import VisibilityOff from '@mui/icons-material/VisibilityOff';
import ArrowForwardIcon from '@mui/icons-material/ArrowForward';
import TuneIcon from '@mui/icons-material/Tune';
import SoupKitchenIcon from '@mui/icons-material/SoupKitchen';
import ReceiptLongIcon from '@mui/icons-material/ReceiptLong';
import TableRestaurantIcon from '@mui/icons-material/TableRestaurant';
import PauseCircleOutlineIcon from '@mui/icons-material/PauseCircleOutline';
import BarChartIcon from '@mui/icons-material/BarChart';
import { api } from '../api.js';
import NexoraLogo from '../components/NexoraLogo.jsx';
import SplashScreen from '../components/SplashScreen.jsx';
import { t } from '../i18n.js';
import Preferences from '../components/Preferences.jsx';

// Shown one by one under the main tagline.
const TAGLINES = [
  [<TuneIcon key="a" />, 'Customise every item, your way'],
  [<SoupKitchenIcon key="b" />, 'Kitchen tickets sent in one tap'],
  [<ReceiptLongIcon key="c" />, 'Quick billing: cash, card or wallet'],
  [<TableRestaurantIcon key="d" />, 'Dine in, takeaway and tables in one place'],
  [<PauseCircleOutlineIcon key="e" />, 'Hold, resume and reprint orders'],
  [<BarChartIcon key="f" />, 'Daily sales reports at a glance'],
];

// Same idea as the other Nexora POS login: a "Welcome back" card on the right, brand and tagline on the left,
// username + password, Remember me, Forgot Password, Login button and a server status chip. No picture.
function Brand() {
  return (
    <Box sx={{ color: '#fff', textAlign: 'left', ml: { lg: -9 }, minWidth: 0 }}>
      <Typography sx={{ fontSize: { xs: 18, md: 26 }, fontWeight: 700 }}>{t("Fresh orders. Made your way.")}</Typography>
      <Stack
        component="ul" spacing={1.5}
        sx={{
          listStyle: 'none', m: 0, mt: 2.5, p: 0,
          '@keyframes tagline-in': { from: { opacity: 0, transform: 'translateX(-14px)' }, to: { opacity: 1, transform: 'none' } },
        }}
      >
        {TAGLINES.map(([icon, label], i) => (
          <Stack
            key={label} component="li" direction="row" alignItems="center" spacing={1.5}
            sx={{
              fontWeight: 600, fontSize: { xs: 14, md: 16 }, opacity: 0.95, animation: `tagline-in .55s ease ${0.3 + i * 0.5}s both`,
              '@media (prefers-reduced-motion: reduce)': { animation: 'none' },
            }}
          >
            <Box sx={{ color: 'primary.main', display: 'flex', width: 34, height: 34, borderRadius: '50%', bgcolor: 'rgba(255,255,255,.1)', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>{icon}</Box>
            <span>{t(label)}</span>
          </Stack>
        ))}
      </Stack>
    </Box>
  );
}

function ServerStatus() {
  const [online, setOnline] = useState(null);
  useEffect(() => {
    let live = true;
    const check = () => fetch('/api/health').then((r) => r.ok).catch(() => false).then((ok) => live && setOnline(ok));
    check();
    const timer = setInterval(check, 15000);
    return () => { live = false; clearInterval(timer); };
  }, []);
  if (online === null) return null;
  return (
    <Chip
      size="small" variant="outlined" color={online ? 'success' : 'error'}
      label={online ? t("Server online") : t("Server offline")}
      icon={<Box sx={{ width: 8, height: 8, borderRadius: '50%', bgcolor: online ? 'success.main' : 'error.main', ml: '8px !important' }} />}
    />
  );
}

export default function LoginPage({ onLogin }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [remember, setRemember] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [forgot, setForgot] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    if (!username.trim() || !password) { setError(t("Enter your username and password.")); return; }
    setBusy(true);
    setError('');
    try {
      const session = await api('/api/auth/login', { method: 'POST', body: JSON.stringify({ username, password, remember }) });
      onLogin(session, remember);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  };

  return (
    <Box sx={{ position: 'relative', minHeight: '100dvh', display: 'flex', alignItems: 'center', background: (t) => `linear-gradient(135deg, ${darken(t.palette.secondary.main, 0.35)} 0%, ${t.palette.secondary.main} 55%, ${lighten(t.palette.secondary.main, 0.12)} 100%)` }}>
      {busy && <SplashScreen message={t("Signing in")} />}
      <Box sx={{ position: 'absolute', top: 16, insetInlineEnd: 16, zIndex: 3 }}><Preferences /></Box>
    <Box sx={{ position: 'absolute', top: { xs: 20, md: 28 }, left: { xs: 20, md: 40 } }}>
      <NexoraLogo size={58} subtitle={t("POINT OF SALE")} />
    </Box>
    <Box
      sx={{
        width: '100%', maxWidth: 1120, mx: 'auto', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: { xs: 4, md: 8 },
        flexDirection: { xs: 'column', md: 'row' }, px: { xs: 2, md: 6 }, py: { xs: 12, md: 0 },
      }}
    >
      <Brand />
      <Box
        component="form" onSubmit={submit} noValidate
        sx={{
          width: '100%', maxWidth: 520, flexShrink: 0, p: { xs: 3.5, md: 6 }, py: { xs: 5, md: 9 }, borderRadius: 3,
          bgcolor: (t) => alpha(t.palette.background.paper, 0.97), boxShadow: '0 16px 40px rgba(0,0,0,.4)',
        }}
      >
          <Typography variant="h4" fontWeight={800} textAlign="center">{t("Welcome back")}</Typography>
          <Typography color="text.secondary" textAlign="center" sx={{ mb: 5 }}>{t("Sign in to continue to Point of Sale")}</Typography>

          {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}

          <Stack spacing={3.25}>
            <TextField
              label={t("Username")} value={username} onChange={(e) => setUsername(e.target.value)} autoFocus autoComplete="username" fullWidth
              slotProps={{ input: { startAdornment: <InputAdornment position="start"><PersonOutlineIcon fontSize="small" color="disabled" /></InputAdornment> } }}
            />
            <TextField
              label={t("Password")} value={password} onChange={(e) => setPassword(e.target.value)} type={show ? 'text' : 'password'}
              autoComplete="current-password" fullWidth
              slotProps={{
                input: {
                  startAdornment: <InputAdornment position="start"><LockOutlinedIcon fontSize="small" color="disabled" /></InputAdornment>,
                  endAdornment: (
                    <InputAdornment position="end">
                      <IconButton aria-label={show ? t("Hide password") : t("Show password")} onClick={() => setShow(!show)} edge="end">
                        {show ? <VisibilityOff /> : <Visibility />}
                      </IconButton>
                    </InputAdornment>
                  ),
                },
              }}
            />
            <Stack direction="row" justifyContent="space-between" alignItems="center" flexWrap="wrap" rowGap={1}>
              <FormControlLabel control={<Checkbox checked={remember} onChange={(e) => setRemember(e.target.checked)} />} label={t("Remember me")} />
              <Link component="button" type="button" underline="hover" onClick={() => setForgot(true)}>{t("Forgot Password?")}</Link>
            </Stack>
            {forgot && (
              <Alert severity="info" onClose={() => setForgot(false)}>{t("Please ask your manager or administrator to reset your password.")}</Alert>
            )}
            <Button type="submit" variant="contained" size="large" fullWidth disabled={busy} endIcon={busy ? <CircularProgress size={18} color="inherit" /> : <ArrowForwardIcon />} sx={{ py: 2, fontSize: 17 }}>
              {busy ? t("Signing in") : t("Login")}
            </Button>
            <Box display="flex" justifyContent="center"><ServerStatus /></Box>
          </Stack>
      </Box>
    </Box>
    </Box>
  );
}
