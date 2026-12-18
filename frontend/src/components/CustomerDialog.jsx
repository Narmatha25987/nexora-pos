import { useEffect, useState } from 'react';
import {
  Alert, Button, Dialog, DialogActions, DialogContent, DialogTitle, List, ListItemButton, ListItemText, Stack, TextField, Typography,
} from '@mui/material';
import { api } from '../api.js';
import { t } from '../i18n.js';

export default function CustomerDialog({ onPick, onClose }) {
  const [search, setSearch] = useState('');
  const [rows, setRows] = useState([]);
  const [form, setForm] = useState({ name: '', mobile: '' });
  const [error, setError] = useState('');

  useEffect(() => {
    let current = true;
    api(`/api/customers?search=${encodeURIComponent(search)}`)
      .then((list) => current && setRows(list)).catch((e) => current && setError(e.message));
    return () => { current = false; };
  }, [search]);

  const add = async (e) => {
    e.preventDefault();
    try {
      onPick(await api('/api/customers', { method: 'POST', body: JSON.stringify(form) }));
    } catch (err) {
      setError(err.message);
    }
  };

  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="xs">
      <DialogTitle>{t("Customer")}</DialogTitle>
      <DialogContent>
        {error && <Alert severity="error" sx={{ mb: 1 }}>{error}</Alert>}
        <TextField autoFocus fullWidth size="small" placeholder={t("Search name or mobile")} value={search} onChange={(e) => setSearch(e.target.value)} />
        <List dense sx={{ maxHeight: 180, overflowY: 'auto' }}>
          {rows.map((c) => (
            <ListItemButton key={c.id} onClick={() => onPick(c)}><ListItemText primary={c.name} secondary={c.mobile} /></ListItemButton>
          ))}
        </List>
        <Typography variant="subtitle2" mb={1}>{t("New customer")}</Typography>
        <Stack component="form" spacing={1} onSubmit={add}>
          <TextField size="small" label={t("Name")} required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          <TextField size="small" label={t("Mobile")} required value={form.mobile} inputProps={{ inputMode: 'tel' }} onChange={(e) => setForm({ ...form, mobile: e.target.value })} />
          <Button type="submit" variant="contained">{t("Add and select")}</Button>
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button color="error" onClick={() => onPick(null)}>{t("No customer")}</Button>
        <Button onClick={onClose}>{t("Close")}</Button>
      </DialogActions>
    </Dialog>
  );
}
