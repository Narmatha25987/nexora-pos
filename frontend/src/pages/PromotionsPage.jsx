import { useEffect, useMemo, useState } from 'react';
import {
  Alert, Box, Button, Checkbox, Chip, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, IconButton, MenuItem, Paper,
  Stack, Switch, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, ToggleButton, ToggleButtonGroup, Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import EditIcon from '@mui/icons-material/Edit';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import { api } from '../api.js';
import { DAY_CODES, dayKey, isLive, money } from '../pricing.js';
import { t, locale } from '../i18n.js';
import { useAsk } from '../components/useDialogs.jsx';

const DAY_LABEL = { SUN: 'Sun', MON: 'Mon', TUE: 'Tue', WED: 'Wed', THU: 'Thu', FRI: 'Fri', SAT: 'Sat' };
const shortDate = (key) => new Date(`${key}T00:00:00`).toLocaleDateString(locale(), { day: '2-digit', month: 'short', year: 'numeric' });
const BILL_TYPES = ['MIN_BILL_DISCOUNT', 'COUPON_DISCOUNT'];

const blank = () => {
  const today = dayKey(new Date());
  const month = dayKey(new Date(Date.now() + 30 * 86_400_000));
  return {
    title: '', description: '', type: 'PERCENT_DISCOUNT', startDate: today, endDate: month, isActive: true,
    products: [], buyGetRows: [], categoryId: '', discountPercent: '', discountAmount: '', billMode: 'percent',
    minBillAmount: '', couponCode: '', applicableDays: [], startTime: '16:00', endTime: '18:00',
  };
};

const toForm = (p) => ({
  ...blank(), ...p, categoryId: p.categoryId ?? '', discountPercent: p.discountPercent ?? '', discountAmount: p.discountAmount ?? '',
  billMode: p.discountPercent ? 'percent' : 'amount', minBillAmount: p.minBillAmount ?? '',
  applicableDays: p.applicableDays ? p.applicableDays.split(',') : [], startTime: p.startTime || '16:00', endTime: p.endTime || '18:00',
});

function status(p, now) {
  if (!p.isActive) return ['Off', 'default'];
  const today = dayKey(now);
  if (today < p.startDate) return ['Scheduled', 'info'];
  if (today > p.endDate) return ['Expired', 'warning'];
  return isLive(p, now) ? ['Live', 'success'] : ['Off', 'default'];
}

export default function PromotionsPage({ can = () => true }) {
  const canEdit = can('promotions.edit');
  const canDelete = can('promotions.delete');
  const [ask, askNode] = useAsk();
  const [rows, setRows] = useState([]);
  const [options, setOptions] = useState({ products: [], categories: [], types: {} });
  const [settings, setSettings] = useState({ currencyCode: 'OMR', decimals: 3 });
  const [search, setSearch] = useState('');
  const [form, setForm] = useState(null);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);

  const load = () => Promise.all([api('/api/promotions'), api('/api/promotions/options'), api('/api/settings')])
    .then(([list, opts, s]) => { setRows(list); setOptions(opts); setSettings(s); setError(''); }).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);

  const productName = (id) => options.products.find((p) => p.id === Number(id))?.name || t("Product {0}", [id]);
  const categoryName = (id) => options.categories.find((c) => c.id === Number(id))?.name || '';

  const summary = (p) => {
    const pct = p.discountPercent ? `${p.discountPercent}%` : '';
    const amt = p.discountAmount ? money(p.discountAmount, settings) : '';
    switch (p.type) {
      case 'PERCENT_DISCOUNT': return t("{0} product(s), {1}", [p.products.length, p.products.map((r) => `${r.discountPercent}%`).join(' / ')]);
      case 'FLAT_DISCOUNT': return t("{0} product(s), {1} each", [p.products.length, p.products.map((r) => money(r.discountAmount, settings)).join(' / ')]);
      case 'BUY_X_GET_Y': return p.buyGetRows.map((r) => t("Buy {0} {1}, get {2} {3} free", [r.buyQty, productName(r.buyProductId), r.getQty, productName(r.getProductId)])).join('; ');
      case 'MIN_BILL_DISCOUNT': return t("{0} off a bill of {1} or more", [pct || amt, money(p.minBillAmount, settings)]);
      case 'COUPON_DISCOUNT': return t("Code {0}: {1} off", [p.couponCode, pct || amt]);
      case 'HAPPY_HOURS': return t("{0} off, {1} to {2}", [pct, p.startTime, p.endTime]);
      case 'WEEKEND_OFFER': return t("{0} off on {1}", [pct, p.applicableDays.split(',').map((d) => t(DAY_LABEL[d])).join(', ')]);
      case 'CATEGORY_DISCOUNT': return t("{0} off {1}", [pct, categoryName(p.categoryId)]);
      default: return '';
    }
  };

  const now = new Date();
  const shown = useMemo(() => {
    const term = search.trim().toLowerCase();
    return rows.filter((r) => `${r.code} ${r.title} ${options.types[r.type] || ''}`.toLowerCase().includes(term));
  }, [rows, search, options]);

  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });
  const changeType = (type) => setForm({ ...blank(), title: form.title, description: form.description, startDate: form.startDate, endDate: form.endDate, isActive: form.isActive, id: form.id, code: form.code, type });
  const rowSet = (list, i, patch) => setForm({ ...form, [list]: form[list].map((r, n) => (n === i ? { ...r, ...patch } : r)) });
  const rowAdd = (list, row) => setForm({ ...form, [list]: [...form[list], row] });
  const rowDel = (list, i) => setForm({ ...form, [list]: form[list].filter((_, n) => n !== i) });

  const save = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const body = { ...form, applicableDays: form.applicableDays.join(',') };
      if (BILL_TYPES.includes(form.type) || form.type === 'WEEKEND_OFFER') {
        if (form.billMode === 'percent' || form.type === 'WEEKEND_OFFER') body.discountAmount = '';
        else body.discountPercent = '';
      }
      await api(form.id ? `/api/promotions/${form.id}` : '/api/promotions', { method: form.id ? 'PUT' : 'POST', body: JSON.stringify(body) });
      setForm(null);
      setInfo('');
      load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const remove = async (row) => {
    if (!(await ask({ title: t("Delete \"{0}\"?", [row.title]), confirmLabel: t("Delete"), danger: true }))) return;
    try {
      const result = await api(`/api/promotions/${row.id}`, { method: 'DELETE' });
      setInfo(result.message || '');
      load();
    } catch (err) {
      setError(err.message);
    }
  };

  const toggle = async (row) => {
    try {
      await api(`/api/promotions/${row.id}`, { method: 'PUT', body: JSON.stringify({ ...toForm(row), applicableDays: row.applicableDays, isActive: !row.isActive, discountPercent: row.discountPercent ?? '', discountAmount: row.discountAmount ?? '' }) });
      load();
    } catch (err) {
      setError(err.message);
    }
  };

  const pctField = (label = 'Discount %') => <TextField label={t(label)} type="number" required value={form.discountPercent} slotProps={{ htmlInput: { min: 0, max: 100, step: 'any' } }} onChange={set('discountPercent')} />;
  const productSelect = (value, onChange, label = 'Product') => (
    <TextField select size="small" label={t(label)} required value={value} onChange={onChange} sx={{ minWidth: 200, flex: 1 }}>
      {options.categories.map((c) => [
        <MenuItem key={`c${c.id}`} disabled sx={{ opacity: '1 !important', fontWeight: 700, fontSize: 12 }}>{c.name}</MenuItem>,
        ...options.products.filter((p) => p.categoryId === c.id).map((p) => <MenuItem key={p.id} value={p.id}>{p.name} ({money(p.price, settings)})</MenuItem>),
      ])}
    </TextField>
  );

  return (
    <Box sx={{ height: '100%', display: 'flex', flexDirection: 'column', gap: 2, p: { xs: 2, md: 3 } }}>
      {askNode}
      <Stack direction="row" spacing={1.5} alignItems="center" flexWrap="wrap" rowGap={1}>
        <Box flex={1} minWidth={200}>
          <Typography variant="h5" color="secondary">{t("Promotions")}</Typography>
          <Typography variant="body2" color="text.secondary">{t("Offers apply by themselves at billing, on the menu price only. Paid extra ingredients are never discounted.")}</Typography>
        </Box>
        <TextField size="small" placeholder={t("Search offers")} value={search} onChange={(e) => setSearch(e.target.value)} sx={{ bgcolor: 'background.paper', minWidth: 220 }} />
        {canEdit && <Button variant="contained" startIcon={<AddIcon />} onClick={() => { setError(''); setInfo(''); setForm(blank()); }}>{t("Create offer")}</Button>}
      </Stack>
      {error && !form && <Alert severity="error" onClose={() => setError('')}>{error}</Alert>}
      {info && <Alert severity="info" onClose={() => setInfo('')}>{info}</Alert>}

      <TableContainer component={Paper} sx={{ flex: 1 }}>
        <Table stickyHeader size="small">
          <TableHead>
            <TableRow>
              <TableCell>{t("Code")}</TableCell><TableCell>{t("Offer")}</TableCell><TableCell>{t("Type")}</TableCell><TableCell>{t("Details")}</TableCell><TableCell>{t("Dates")}</TableCell>
              <TableCell>{t("Status")}</TableCell><TableCell align="right">{t("Used")}</TableCell><TableCell align="center">{t("On")}</TableCell><TableCell />
            </TableRow>
          </TableHead>
          <TableBody>
            {shown.map((r) => {
              const [statusText, color] = status(r, now);
              const label = t(statusText);
              return (
                <TableRow key={r.id} hover>
                  <TableCell>{r.code}</TableCell>
                  <TableCell sx={{ fontWeight: 600 }}>{r.title}</TableCell>
                  <TableCell>{options.types[r.type] || r.type}</TableCell>
                  <TableCell sx={{ maxWidth: 320 }}>{summary(r)}</TableCell>
                  <TableCell sx={{ whiteSpace: 'nowrap' }}>{t("{0} to {1}", [shortDate(r.startDate), shortDate(r.endDate)])}</TableCell>
                  <TableCell><Chip size="small" label={label} color={color} /></TableCell>
                  <TableCell align="right">{r.usageCount}</TableCell>
                  <TableCell align="center"><Switch size="small" checked={r.isActive} onChange={() => toggle(r)} inputProps={{ 'aria-label': t("{0} on or off", [r.title]) }} /></TableCell>
                  <TableCell align="right" sx={{ whiteSpace: 'nowrap' }}>
                    {canEdit && <IconButton aria-label={t("Edit {0}", [r.title])} onClick={() => { setError(''); setForm(toForm(r)); }}><EditIcon /></IconButton>}
                    {canDelete && <IconButton aria-label={t("Delete {0}", [r.title])} color="error" onClick={() => remove(r)}><DeleteOutlineIcon /></IconButton>}
                  </TableCell>
                </TableRow>
              );
            })}
            {shown.length === 0 && <TableRow><TableCell colSpan={9} align="center" sx={{ py: 4, color: 'text.secondary' }}>{t("No offers yet. Tap \"Create offer\".")}</TableCell></TableRow>}
          </TableBody>
        </Table>
      </TableContainer>

      <Dialog open={Boolean(form)} onClose={() => setForm(null)} fullWidth maxWidth="md">
        {form && (
          <Box component="form" onSubmit={save}>
            <DialogTitle>{form.id ? t("Edit offer {0}", [form.code]) : t("Create offer")}</DialogTitle>
            <DialogContent>
              <Stack spacing={2} sx={{ mt: 0.5 }}>
                {error && <Alert severity="error">{error}</Alert>}
                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                  <TextField label={t("Offer title")} required value={form.title} onChange={set('title')} sx={{ flex: 2 }} inputProps={{ maxLength: 80 }} />
                  <TextField select label={t("Offer type")} value={form.type} onChange={(e) => changeType(e.target.value)} sx={{ flex: 1.5 }}>
                    {Object.entries(options.types).map(([key, label]) => <MenuItem key={key} value={key}>{t(label)}</MenuItem>)}
                  </TextField>
                </Stack>
                <TextField label={t("Description (optional)")} value={form.description} onChange={set('description')} inputProps={{ maxLength: 300 }} />
                <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2} alignItems="center">
                  <TextField type="date" label={t("Start date")} required value={form.startDate} onChange={set('startDate')} slotProps={{ inputLabel: { shrink: true } }} sx={{ flex: 1 }} />
                  <TextField type="date" label={t("End date")} required value={form.endDate} onChange={set('endDate')} slotProps={{ inputLabel: { shrink: true } }} sx={{ flex: 1 }} />
                  <FormControlLabel control={<Switch checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} />} label={t("Switched on")} />
                </Stack>

                {['PERCENT_DISCOUNT', 'FLAT_DISCOUNT'].includes(form.type) && (
                  <Stack spacing={1}>
                    <Typography variant="subtitle2">{t("Products")}</Typography>
                    {form.products.map((r, i) => (
                      <Stack key={i} direction="row" spacing={1} alignItems="center">
                        {productSelect(r.productId ?? '', (e) => rowSet('products', i, { productId: e.target.value }))}
                        {form.type === 'PERCENT_DISCOUNT'
                          ? <TextField size="small" label={t("Discount %")} type="number" required value={r.discountPercent ?? ''} sx={{ width: 130 }} slotProps={{ htmlInput: { min: 0, max: 100, step: 'any' } }} onChange={(e) => rowSet('products', i, { discountPercent: e.target.value })} />
                          : <TextField size="small" label={t("Off each ({0})", [settings.currencyCode])} type="number" required value={r.discountAmount ?? ''} sx={{ width: 150 }} slotProps={{ htmlInput: { min: 0, step: 'any' } }} onChange={(e) => rowSet('products', i, { discountAmount: e.target.value })} />}
                        <IconButton aria-label={t("Remove product")} color="error" onClick={() => rowDel('products', i)}><DeleteOutlineIcon /></IconButton>
                      </Stack>
                    ))}
                    <Box><Button size="small" startIcon={<AddIcon />} onClick={() => rowAdd('products', { productId: '', discountPercent: '', discountAmount: '' })}>{t("Add product")}</Button></Box>
                  </Stack>
                )}

                {form.type === 'BUY_X_GET_Y' && (
                  <Stack spacing={1}>
                    <Typography variant="subtitle2">{t("Buy and get")}</Typography>
                    {form.buyGetRows.map((r, i) => (
                      <Stack key={i} direction="row" spacing={1} alignItems="center" flexWrap="wrap" rowGap={1}>
                        <TextField size="small" label={t("Buy qty")} type="number" required value={r.buyQty ?? ''} sx={{ width: 90 }} slotProps={{ htmlInput: { min: 1, step: 1 } }} onChange={(e) => rowSet('buyGetRows', i, { buyQty: e.target.value })} />
                        {productSelect(r.buyProductId ?? '', (e) => rowSet('buyGetRows', i, { buyProductId: e.target.value }), 'Buy product')}
                        <TextField size="small" label={t("Get qty free")} type="number" required value={r.getQty ?? ''} sx={{ width: 110 }} slotProps={{ htmlInput: { min: 1, step: 1 } }} onChange={(e) => rowSet('buyGetRows', i, { getQty: e.target.value })} />
                        {productSelect(r.getProductId ?? '', (e) => rowSet('buyGetRows', i, { getProductId: e.target.value }), 'Free product')}
                        <IconButton aria-label={t("Remove row")} color="error" onClick={() => rowDel('buyGetRows', i)}><DeleteOutlineIcon /></IconButton>
                      </Stack>
                    ))}
                    <Box><Button size="small" startIcon={<AddIcon />} onClick={() => rowAdd('buyGetRows', { buyProductId: '', buyQty: 1, getProductId: '', getQty: 1 })}>{t("Add row")}</Button></Box>
                  </Stack>
                )}

                {form.type === 'CATEGORY_DISCOUNT' && (
                  <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                    <TextField select label={t("Category")} required value={form.categoryId} onChange={set('categoryId')} sx={{ flex: 1 }}>
                      {options.categories.map((c) => <MenuItem key={c.id} value={c.id}>{c.name}</MenuItem>)}
                    </TextField>
                    {pctField()}
                  </Stack>
                )}

                {['MIN_BILL_DISCOUNT', 'COUPON_DISCOUNT'].includes(form.type) && (
                  <Stack spacing={2}>
                    <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                      {form.type === 'MIN_BILL_DISCOUNT' && <TextField label={t("Minimum bill ({0})", [settings.currencyCode])} type="number" required value={form.minBillAmount} slotProps={{ htmlInput: { min: 0, step: 'any' } }} onChange={set('minBillAmount')} sx={{ flex: 1 }} />}
                      {form.type === 'COUPON_DISCOUNT' && <TextField label={t("Coupon code")} required value={form.couponCode} onChange={(e) => setForm({ ...form, couponCode: e.target.value.toUpperCase() })} inputProps={{ maxLength: 30 }} helperText={t("The cashier types this code at billing.")} sx={{ flex: 1 }} />}
                    </Stack>
                    <Stack direction="row" spacing={2} alignItems="center">
                      <ToggleButtonGroup exclusive size="small" color="primary" value={form.billMode} onChange={(e, v) => v && setForm({ ...form, billMode: v })}>
                        <ToggleButton value="percent">{t("% off")}</ToggleButton>
                        <ToggleButton value="amount">{t("Amount off")}</ToggleButton>
                      </ToggleButtonGroup>
                      {form.billMode === 'percent'
                        ? pctField()
                        : <TextField label={t("Discount amount ({0})", [settings.currencyCode])} type="number" required value={form.discountAmount} slotProps={{ htmlInput: { min: 0, step: 'any' } }} onChange={set('discountAmount')} />}
                    </Stack>
                  </Stack>
                )}

                {form.type === 'WEEKEND_OFFER' && (
                  <Stack spacing={1}>
                    <Typography variant="subtitle2">{t("Days of the week")}</Typography>
                    <Stack direction="row" flexWrap="wrap" useFlexGap spacing={0.5}>
                      {DAY_CODES.map((d) => (
                        <FormControlLabel
                          key={d} label={t(DAY_LABEL[d])}
                          control={<Checkbox checked={form.applicableDays.includes(d)} onChange={(e) => setForm({ ...form, applicableDays: e.target.checked ? [...form.applicableDays, d] : form.applicableDays.filter((x) => x !== d) })} />}
                        />
                      ))}
                    </Stack>
                    <Box sx={{ maxWidth: 200 }}>{pctField()}</Box>
                  </Stack>
                )}

                {form.type === 'HAPPY_HOURS' && (
                  <Stack direction={{ xs: 'column', sm: 'row' }} spacing={2}>
                    <TextField type="time" label={t("From")} required value={form.startTime} onChange={set('startTime')} slotProps={{ inputLabel: { shrink: true } }} sx={{ flex: 1 }} />
                    <TextField type="time" label={t("To")} required value={form.endTime} onChange={set('endTime')} slotProps={{ inputLabel: { shrink: true } }} sx={{ flex: 1 }} />
                    <Box sx={{ flex: 1, display: 'flex' }}>{pctField()}</Box>
                  </Stack>
                )}
              </Stack>
            </DialogContent>
            <DialogActions>
              <Button onClick={() => setForm(null)}>{t("Cancel")}</Button>
              <Button type="submit" variant="contained" disabled={busy}>{form.id ? t("Save changes") : t("Create offer")}</Button>
            </DialogActions>
          </Box>
        )}
      </Dialog>
    </Box>
  );
}
