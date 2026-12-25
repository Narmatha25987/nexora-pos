import { useEffect, useState } from 'react';
import { Alert, Box, Button, Paper, Stack, TextField, Typography } from '@mui/material';
import SaveIcon from '@mui/icons-material/Save';
import { api } from '../api.js';
import { can } from '../auth.js';
import { t } from '../i18n.js';
import LogoField from '../components/LogoField.jsx';

export default function SettingsPage({ user }) {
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
      <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>{admin ? t("The shop, currency and tax used on the POS screen, bills and reports.") : t("Only a person allowed to edit settings can change the shop details. Your colours are in My Profile.")}</Typography>

      {error && <Alert severity="error" sx={{ mb: 1.5, maxWidth: 720 }}>{error}</Alert>}
      {admin && form && (
        <Paper component="form" onSubmit={save} sx={{ p: 2.5, maxWidth: 720 }}>
          <Typography fontWeight={700} sx={{ mb: 1.5 }}>{t("Shop")}</Typography>
          <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1.5, mb: 3 }}>
            <TextField label={t("Shop name")} required value={form.shopName} onChange={set('shopName')} />
            <TextField label={t("Number of tables")} type="number" required value={form.tableCount} slotProps={{ htmlInput: { min: 1, max: 200 } }} onChange={set('tableCount')} />
          </Box>

          <Typography fontWeight={700} sx={{ mb: 0.5 }}>{t("Company details on the bill")}</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>{t("A box left empty is not printed.")}</Typography>
          <LogoField value={form.logo || ''} onChange={(logo) => { setSaved(false); setForm({ ...form, logo }); }} />
          <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1.5, mb: 3 }}>
            <TextField label={t("Address")} multiline minRows={2} value={form.address} slotProps={{ htmlInput: { maxLength: 200 } }} onChange={set('address')} sx={{ gridColumn: '1 / -1' }} />
            <TextField label={t("Phone number")} value={form.phone} slotProps={{ htmlInput: { maxLength: 40 } }} onChange={set('phone')} />
            <TextField label={t("VAT registration number")} value={form.vatNumber} slotProps={{ htmlInput: { maxLength: 40 } }} onChange={set('vatNumber')} />
            <TextField label={t("Message at the bottom of the bill")} placeholder={t("Thank you!")} value={form.receiptFooter} slotProps={{ htmlInput: { maxLength: 200 } }} onChange={set('receiptFooter')} sx={{ gridColumn: '1 / -1' }} />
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
