import { Chip, TextField } from '@mui/material';
import { t } from '../i18n.js';

export const thisMonth = () => new Date().toISOString().slice(0, 7);
export const today = () => new Date().toISOString().slice(0, 10);
export const monthLabel = (m) => (m ? new Date(`${m}-01T00:00:00`).toLocaleDateString([], { month: 'long', year: 'numeric' }) : '');
export const ymd = (d) => (d ? new Date(d).toLocaleDateString([], { dateStyle: 'medium' }) : '-');
export const days = (n) => Number(n ?? 0).toLocaleString(undefined, { maximumFractionDigits: 2 });

export const MonthField = ({ value, onChange, label = 'Month', max = thisMonth(), sx }) => (
  <TextField size="small" type="month" label={t(label)} value={value} onChange={(e) => e.target.value && onChange(e.target.value)} InputLabelProps={{ shrink: true }} inputProps={{ max }} sx={{ bgcolor: 'background.paper', width: 190, ...sx }} />
);

const TONE = { DRAFT: 'default', APPROVED: 'info', PAID: 'success', CANCELLED: 'error', PENDING: 'warning', POSTED: 'success', WAITING: 'default', ACTIVE: 'success', INACTIVE: 'default' };
const LABEL = { DRAFT: 'Draft', APPROVED: 'Approved', PAID: 'Paid', CANCELLED: 'Cancelled', PENDING: 'Ready to send', POSTED: 'Sent to Finance', WAITING: 'Waiting for payment', ACTIVE: 'Active', INACTIVE: 'Left / inactive' };
export const PayChip = ({ status }) => <Chip size="small" color={TONE[status] || 'default'} variant={status === 'DRAFT' || status === 'WAITING' ? 'outlined' : 'filled'} label={t(LABEL[status] || status)} />;
