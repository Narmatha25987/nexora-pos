import { useEffect, useState } from 'react';
import { Alert, Box, Button, ButtonBase, Paper, Stack, TextField, Typography } from '@mui/material';
import CheckIcon from '@mui/icons-material/Check';
import SaveIcon from '@mui/icons-material/Save';
import { api } from '../api.js';
import { ACCENTS, SIDEBARS, sidebarLook, useAccent } from '../theme.js';
import { can } from '../auth.js';
import { t } from '../i18n.js';

export default function SettingsPage({ user }) {
  const { accent, setAccent, sidebar, setSidebar } = useAccent();
  const admin = can(user, 'settings.edit');
  const [form, setForm] = useState(null);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);

  useEffect(() => { if (admin) api('/api/settings').then(setForm).catch((e) => setError(e.message)); }, []);
  const set = (key) => (e) => { setSaved(false); setForm({ ...form, [key]: e.target.value }); };

  const save = async (e) => {
    e.preventDefault();
    try {
      setForm(await api('/api/settings', { method: 'PUT', body: JSON.stringify(form) }));
      setError('');
      setSaved(true);
    } catch (err) {
      setError(err.message);
      setSaved(false);
    }
  };

  return (
    <Box sx={{ height: '100%', overflowY: 'auto', p: { xs: 2, md: 3 } }}>
      <Typography variant="h5" color="secondary">{t("Settings")}</Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>{admin ? t("Your colour theme, and the shop, currency and tax used on the POS screen, bills and reports.") : t("Your colour theme.")}</Typography>

      <Paper sx={{ p: 2.5, maxWidth: 720, mb: 2 }}>
        <Typography fontWeight={700}>{t("Colour theme")}</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>{t("Buttons, highlights and table headers use this colour. It is saved for your login on this device.")}</Typography>
        <Stack direction="row" flexWrap="wrap" gap={1.5}>
          {ACCENTS.map((a) => (
            <ButtonBase
              key={a.key} onClick={() => setAccent(a.key)} aria-label={t("{0} theme", [t(a.label)])} aria-pressed={accent === a.key}
              sx={{ flexDirection: 'column', gap: 0.5, p: 1, borderRadius: 2, border: '2px solid', borderColor: accent === a.key ? a.color : 'transparent', width: 84 }}
            >
              <Box sx={{ width: 40, height: 40, borderRadius: '50%', bgcolor: a.color, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff' }}>
                {accent === a.key && <CheckIcon />}
              </Box>
              <Typography variant="caption" fontWeight={accent === a.key ? 700 : 500}>{t(a.label)}</Typography>
            </ButtonBase>
          ))}
        </Stack>

        <Typography fontWeight={700} sx={{ mt: 3 }}>{t("Sidebar colour")}</Typography>
        <Typography variant="body2" color="text.secondary">{t("The menu on the left and the page headings. Dark, gradient or light.")}</Typography>
        {['Dark', 'Gradient', 'Light'].map((group) => (
          <Box key={group} sx={{ mt: 1.5 }}>
            <Typography variant="caption" color="text.secondary" fontWeight={700} sx={{ textTransform: 'uppercase', letterSpacing: 1 }}>{t(group)}</Typography>
            <Stack direction="row" flexWrap="wrap" gap={1.5} sx={{ mt: 0.75 }}>
              {SIDEBARS.filter((x) => x.group === group).map((x) => {
                const look = sidebarLook(x.key, accent);
                const chosen = sidebar === x.key;
                return (
                  <ButtonBase
                    key={x.key} onClick={() => setSidebar(x.key)} aria-label={t("{0} sidebar", [t(x.label)])} aria-pressed={chosen}
                    sx={{ flexDirection: 'column', gap: 0.5, p: 0.75, borderRadius: 2, border: '2px solid', borderColor: chosen ? 'primary.main' : 'transparent', width: 84 }}
                  >
                    <Box sx={{ width: 64, height: 44, borderRadius: 1.5, background: look.css, border: '1px solid #D5D9E0', color: look.dark ? '#fff' : '#1F2A3C', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                      {chosen ? <CheckIcon /> : <Box sx={{ width: 30, height: 4, borderRadius: 2, bgcolor: 'currentColor', opacity: 0.45 }} />}
                    </Box>
                    <Typography variant="caption" fontWeight={chosen ? 700 : 500}>{t(x.label)}</Typography>
                  </ButtonBase>
                );
              })}
            </Stack>
          </Box>
        ))}
      </Paper>
      {error && <Alert severity="error" sx={{ mb: 1.5, maxWidth: 720 }}>{error}</Alert>}
      {admin && form && (
        <Paper component="form" onSubmit={save} sx={{ p: 2.5, maxWidth: 720 }}>
          <Typography fontWeight={700} sx={{ mb: 1.5 }}>{t("Shop")}</Typography>
          <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1.5, mb: 3 }}>
            <TextField label={t("Shop name")} required value={form.shopName} onChange={set('shopName')} />
            <TextField label={t("Number of tables")} type="number" required value={form.tableCount} slotProps={{ htmlInput: { min: 1, max: 200 } }} onChange={set('tableCount')} />
          </Box>

          <Typography fontWeight={700} sx={{ mb: 1.5 }}>{t("Currency and tax")}</Typography>
          <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1.5 }}>
            <TextField label={t("Currency")} value="OMR (3 decimals)" disabled />
            <Box />
            <TextField label={t("Tax name (VAT)")} value={form.taxName} onChange={set('taxName')} />
            <TextField label={t("Tax %")} type="number" value={form.taxPercent} slotProps={{ htmlInput: { min: 0, max: 100, step: 'any' } }} onChange={set('taxPercent')} />
          </Box>
          <Alert severity="info" sx={{ mt: 2 }}>
            {t("All prices and payments are in OMR. Enter product prices in Products and ingredient costs in Ingredients in OMR.")}
          </Alert>

          <Stack direction="row" alignItems="center" spacing={2} sx={{ mt: 2.5 }}>
            <Button type="submit" variant="contained" startIcon={<SaveIcon />}>{t("Save settings")}</Button>
            {saved && <Typography color="success.main" fontWeight={600}>{t("Saved. The POS screen picks it up when you open it.")}</Typography>}
          </Stack>
        </Paper>
      )}
    </Box>
  );
}
