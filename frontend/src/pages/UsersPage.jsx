import { useEffect, useState } from 'react';
import {
  Alert, Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, IconButton, MenuItem, Paper, Stack, Switch,
  Table, TableBody, TableCell, TableContainer, TableHead, TableRow, TextField, Typography,
} from '@mui/material';
import AddIcon from '@mui/icons-material/Add';
import EditIcon from '@mui/icons-material/Edit';
import { api } from '../api.js';

const ROLES = [
  ['ADMIN', 'Admin', 'Everything, including users and settings'],
  ['MANAGER', 'Manager', 'Sells, plus products, recipes, customers and reports'],
  ['CASHIER', 'Cashier', 'Sells only'],
];
const EMPTY = { username: '', name: '', role: 'CASHIER', password: '', isActive: true };

export default function UsersPage({ user }) {
  const [rows, setRows] = useState([]);
  const [form, setForm] = useState(null);
  const [error, setError] = useState('');

  const load = () => api('/api/users').then((r) => { setRows(r); setError(''); }).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);

  const save = async (e) => {
    e.preventDefault();
    try {
      await api(form.id ? `/api/users/${form.id}` : '/api/users', { method: form.id ? 'PUT' : 'POST', body: JSON.stringify(form) });
      setForm(null);
      load();
    } catch (err) {
      setError(err.message);
    }
  };
  const self = form?.id === user.id;

  return (
    <Box sx={{ height: '100%', display: 'flex', flexDirection: 'column', gap: 1.5, p: 2 }}>
      <Stack direction="row" spacing={1.5} alignItems="center">
        <Box flex={1}>
          <Typography variant="h5" color="secondary">Users & Roles</Typography>
          <Typography variant="body2" color="text.secondary">Who can log in and what they can open.</Typography>
        </Box>
        <Button variant="contained" startIcon={<AddIcon />} onClick={() => { setError(''); setForm(EMPTY); }}>Add user</Button>
      </Stack>
      {error && !form && <Alert severity="error">{error}</Alert>}

      <TableContainer component={Paper} sx={{ flex: 1 }}>
        <Table stickyHeader size="small">
          <TableHead><TableRow><TableCell>Name</TableCell><TableCell>Username</TableCell><TableCell>Role</TableCell><TableCell>Status</TableCell><TableCell /></TableRow></TableHead>
          <TableBody>
            {rows.map((r) => (
              <TableRow key={r.id} hover>
                <TableCell sx={{ fontWeight: 600 }}>{r.name}{r.id === user.id ? ' (you)' : ''}</TableCell>
                <TableCell>{r.username}</TableCell>
                <TableCell>{ROLES.find((x) => x[0] === r.role)?.[1] || r.role}</TableCell>
                <TableCell><Chip size="small" color={r.isActive ? 'success' : 'default'} label={r.isActive ? 'Active' : 'Disabled'} /></TableCell>
                <TableCell align="right"><IconButton aria-label={`Edit ${r.name}`} onClick={() => { setError(''); setForm({ ...r, password: '' }); }}><EditIcon /></IconButton></TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>

      <Dialog open={Boolean(form)} onClose={() => setForm(null)} fullWidth maxWidth="xs">
        {form && (
          <Box component="form" onSubmit={save} autoComplete="off">
            <DialogTitle>{form.id ? 'Edit user' : 'New user'}</DialogTitle>
            <DialogContent>
              {error && <Alert severity="error" sx={{ mb: 1 }}>{error}</Alert>}
              <Stack spacing={1.5} sx={{ pt: 1 }}>
                <TextField label="Full name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
                <TextField label="Username" required disabled={Boolean(form.id)} value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} helperText={form.id ? 'The username cannot be changed.' : 'Letters, numbers, dot, dash or underscore.'} />
                <TextField select label="Role" disabled={self} value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} helperText={ROLES.find((x) => x[0] === form.role)?.[2]}>
                  {ROLES.map(([key, label]) => <MenuItem key={key} value={key}>{label}</MenuItem>)}
                </TextField>
                <TextField
                  label={form.id ? 'New password (leave empty to keep)' : 'Password'} type="password" required={!form.id} autoComplete="new-password"
                  value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} helperText="At least 6 characters."
                />
                <FormControlLabel label="Active (turn off to stop this person logging in)" control={<Switch disabled={self} checked={form.isActive} onChange={(e) => setForm({ ...form, isActive: e.target.checked })} />} />
              </Stack>
            </DialogContent>
            <DialogActions><Button onClick={() => setForm(null)}>Cancel</Button><Button type="submit" variant="contained">Save</Button></DialogActions>
          </Box>
        )}
      </Dialog>
    </Box>
  );
}
