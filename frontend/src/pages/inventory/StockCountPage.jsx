import { useEffect, useMemo, useState } from 'react';
import { Alert, Button, Chip, Paper, Stack, Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField } from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import ArrowBackIcon from '@mui/icons-material/ArrowBack';
import { api } from '../../api.js';
import { t } from '../../i18n.js';
import { OutletSelect, Page, defaultOutlet, qty, useLookups, when } from '../../components/stockKit.jsx';

export default function StockCountPage({ user, can = () => true }) {
  const { outlets } = useLookups();
  const canCount = can('stock_count.create');
  const [list, setList] = useState([]);
  const [outletId, setOutletId] = useState('');
  const [current, setCurrent] = useState(null);
  const [typed, setTyped] = useState({});
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const load = () => api('/api/stock/counts').then(setList).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);
  useEffect(() => { if (outlets.length && outletId === '') setOutletId(defaultOutlet(outlets, user)); }, [outlets]);

  const openCount = async (id) => {
    try {
      const c = await api(`/api/stock/counts/${id}`);
      setCurrent(c); setTyped(Object.fromEntries(c.lines.map((l) => [l.ingredientId, l.countedQty ?? '']))); setError(''); setNote('');
    } catch (e) { setError(e.message); }
  };
  const start = async () => {
    try { const c = await api('/api/stock/counts', { method: 'POST', body: JSON.stringify({ outletId }) }); await load(); await openCount(c.id); } catch (e) { setError(e.message); }
  };
  const payload = () => ({ lines: current.lines.map((l) => ({ ingredientId: l.ingredientId, countedQty: typed[l.ingredientId] ?? '' })) });
  const saveDraft = async () => {
    try { const c = await api(`/api/stock/counts/${current.id}`, { method: 'PUT', body: JSON.stringify(payload()) }); setCurrent(c); setNote(t("Count saved.")); load(); } catch (e) { setError(e.message); }
  };
  const post = async () => {
    if (!window.confirm(t("Post this count? Stock will be changed to match what you counted."))) return;
    try {
      await api(`/api/stock/counts/${current.id}`, { method: 'PUT', body: JSON.stringify(payload()) });
      const c = await api(`/api/stock/counts/${current.id}/post`, { method: 'POST' });
      setCurrent(c); setNote(t("Posted. {0} ingredient(s) changed.", [c.changed])); load();
    } catch (e) { setError(e.message); }
  };

  const lines = useMemo(() => {
    const term = search.trim().toLowerCase();
    return (current?.lines || []).filter((l) => !term || `${l.name} ${l.category}`.toLowerCase().includes(term));
  }, [current, search]);

  if (current) {
    const draft = current.status === 'DRAFT';
    return (
      <Page title="Stock Count" subtitle={`${current.number} - ${current.outlet}`} error={error}
        actions={<>
          <Button startIcon={<ArrowBackIcon />} onClick={() => { setCurrent(null); setError(''); load(); }}>{t("Back")}</Button>
          <TextField size="small" placeholder={t("Search")} value={search} onChange={(e) => setSearch(e.target.value)} sx={{ bgcolor: 'background.paper' }} />
          {draft && canCount && <><Button variant="outlined" onClick={saveDraft}>{t("Save progress")}</Button><Button variant="contained" onClick={post}>{t("Post count")}</Button></>}
        </>}>
        {note && <Alert severity="success" onClose={() => setNote('')}>{note}</Alert>}
        {draft && <Alert severity="info">{t("Type what you counted. Leave a row empty to skip it. The system quantity is as of when the count was started.")}</Alert>}
        <TableContainer component={Paper} sx={{ flex: 1, minHeight: 240 }}>
          <Table stickyHeader size="small">
            <TableHead><TableRow>
              <TableCell>{t("Ingredient")}</TableCell><TableCell>{t("Category")}</TableCell><TableCell align="right">{t("System")}</TableCell>
              <TableCell align="right">{t("Counted")}</TableCell><TableCell align="right">{t("Difference")}</TableCell>
            </TableRow></TableHead>
            <TableBody>
              {lines.map((l) => {
                const counted = draft ? typed[l.ingredientId] : l.countedQty;
                const has = counted !== '' && counted != null;
                const diff = has ? Math.round((Number(counted) - l.systemQty) * 1000) / 1000 : null;
                return (
                  <TableRow key={l.ingredientId} hover>
                    <TableCell>{l.name}</TableCell><TableCell>{l.category || '-'}</TableCell>
                    <TableCell align="right">{qty(l.systemQty)} {l.unit}</TableCell>
                    <TableCell align="right">
                      {draft && canCount
                        ? <TextField size="small" type="number" value={typed[l.ingredientId] ?? ''} inputProps={{ min: 0, step: 'any', 'aria-label': l.name }} onChange={(e) => setTyped({ ...typed, [l.ingredientId]: e.target.value })} sx={{ width: 120 }} />
                        : has ? `${qty(counted)} ${l.unit}` : '-'}
                    </TableCell>
                    <TableCell align="right" sx={{ fontWeight: 700, color: diff > 0 ? 'success.main' : diff < 0 ? 'error.main' : undefined }}>{diff == null ? '-' : `${diff > 0 ? '+' : ''}${qty(diff)}`}</TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </TableContainer>
      </Page>
    );
  }

  return (
    <Page title="Stock Count" subtitle="Count what is on the shelf and compare it with the system" error={error}
      actions={canCount && <><OutletSelect outlets={outlets} value={outletId} onChange={setOutletId} /><Button variant="contained" startIcon={<AddIcon />} onClick={start}>{t("Start a count")}</Button></>}>
      <TableContainer component={Paper} sx={{ flex: 1, minHeight: 240 }}>
        <Table stickyHeader size="small">
          <TableHead><TableRow>
            <TableCell>{t("Number")}</TableCell><TableCell>{t("Outlet")}</TableCell><TableCell>{t("Started")}</TableCell>
            <TableCell>{t("Counted")}</TableCell><TableCell>{t("Status")}</TableCell><TableCell />
          </TableRow></TableHead>
          <TableBody>
            {list.map((c) => (
              <TableRow key={c.id} hover>
                <TableCell><b>{c.number}</b></TableCell><TableCell>{c.outlet}</TableCell><TableCell>{when(c.createdAt)}</TableCell>
                <TableCell>{c.counted} / {c.items}</TableCell>
                <TableCell><Chip size="small" color={c.status === 'POSTED' ? 'success' : 'warning'} label={t(c.status === 'POSTED' ? 'Posted' : 'In progress')} /></TableCell>
                <TableCell align="right"><Button onClick={() => openCount(c.id)}>{t(c.status === 'POSTED' ? 'View' : 'Continue')}</Button></TableCell>
              </TableRow>
            ))}
            {list.length === 0 && <TableRow><TableCell colSpan={6} align="center" sx={{ py: 5, color: 'text.secondary' }}>{t("Nothing here yet.")}</TableCell></TableRow>}
          </TableBody>
        </Table>
      </TableContainer>
    </Page>
  );
}
