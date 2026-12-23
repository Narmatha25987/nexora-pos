import { Box, Typography } from '@mui/material';
import { keyframes } from '@mui/system';
import { t } from '../i18n.js';

const spin = keyframes`from { transform: rotate(0deg); } to { transform: rotate(360deg); }`;
// Shows up only if loading takes a moment (a quick load never flashes it).
const appear = keyframes`from { opacity: 0; } to { opacity: 1; }`;

/**
 * Loading screen: the NEXORA wordmark with the O drawn as an orange ring that spins.
 * fullScreen covers the whole window (after login); otherwise it fills the space it is placed in.
 */
export default function SplashScreen({ message, fullScreen = true, delay = 250 }) {
  return (
    <Box
      role="status" aria-live="polite" aria-label={message || t("Loading")}
      sx={{
        ...(fullScreen ? { position: 'fixed', inset: 0, zIndex: 4000 } : { height: '100%', minHeight: 260 }),
        display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 1.5,
        bgcolor: 'background.default', animation: `${appear} .25s ease ${delay}ms both`,
      }}
    >
      <Typography component="div" sx={{ fontWeight: 800, fontSize: { xs: 40, md: 56 }, letterSpacing: '0.12em', lineHeight: 1, color: 'text.primary', display: 'flex', alignItems: 'center' }}>
        NEX
        {/* The O is a ring with a gap that turns, like a loading symbol (a plain letter O looks the same at every angle). */}
        <Box component="span" aria-hidden="true" sx={{ display: 'inline-block', width: '0.74em', height: '0.74em', mx: '0.04em', color: '#FF6A03' }}>
          <Box
            component="svg" viewBox="0 0 50 50"
            sx={{ display: 'block', width: '100%', height: '100%', '@media (prefers-reduced-motion: no-preference)': { animation: `${spin} .9s linear infinite` } }}
          >
            <circle cx="25" cy="25" r="20" fill="none" stroke="currentColor" strokeOpacity="0.18" strokeWidth="7" />
            <circle cx="25" cy="25" r="20" fill="none" stroke="currentColor" strokeWidth="7" strokeLinecap="round" strokeDasharray="72 126" />
          </Box>
        </Box>
        RA
      </Typography>
      <Typography sx={{ color: 'text.secondary', fontWeight: 700, fontSize: { xs: 12, md: 15 }, letterSpacing: '0.3em' }}>{t("POINT OF SALE")}</Typography>
      {message && <Typography variant="body2" color="text.secondary" mt={1}>{message}</Typography>}
    </Box>
  );
}
