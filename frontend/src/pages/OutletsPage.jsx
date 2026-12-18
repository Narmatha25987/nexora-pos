import { Chip } from '@mui/material';
import MasterPage, { StatusChip } from '../components/MasterPage.jsx';
import { t } from '../i18n.js';

const EMPTY = { code: '', name: '', address: '', phone: '', isMain: false, isActive: true };

export default function OutletsPage({ can = () => true }) {
  return (
    <MasterPage
      title="Outlet Management" subtitle="Branches and outlets, each with its own stock and sales" endpoint="/api/outlets"
      canEdit={can('outlets.edit')} empty={EMPTY} addLabel="Add outlet" newTitle="New outlet" editTitle="Edit outlet" searchKeys={['code', 'name', 'address']}
      columns={[
        { key: 'code', label: 'Code' },
        { key: 'name', label: 'Name', render: (r) => <>{r.name} {r.isMain && <Chip size="small" color="secondary" label={t("Main outlet")} sx={{ ms: 1 }} />}</> },
        { key: 'address', label: 'Address' },
        { key: 'phone', label: 'Phone' },
        { key: 'users', label: 'Users', align: 'right' },
        { key: 'orders', label: 'Orders', align: 'right' },
        { key: 'isActive', label: 'Status', render: (r) => <StatusChip active={r.isActive} /> },
      ]}
      fields={[
        { key: 'code', label: 'Outlet code', required: true, hint: 'Letters, numbers, dash. Example: DXB-1' },
        { key: 'name', label: 'Outlet name', required: true },
        { key: 'address', label: 'Address', full: true },
        { key: 'phone', label: 'Phone' },
        { key: 'isMain', label: 'Main outlet', type: 'switch', disabled: (f) => f.isMain && f.id, hint: 'Choose another outlet as main to change this.' },
        { key: 'isActive', label: 'Active', type: 'switch', disabled: (f) => f.isMain },
      ]}
    />
  );
}
