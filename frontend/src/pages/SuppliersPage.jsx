import MasterPage, { StatusChip } from '../components/MasterPage.jsx';
import { t } from '../i18n.js';

const EMPTY = { code: '', name: '', contactPerson: '', phone: '', email: '', address: '', vatNumber: '', paymentTermsDays: 0, notes: '', isActive: true };

export default function SuppliersPage({ can = () => true }) {
  return (
    <MasterPage
      title="Suppliers" subtitle="Supplier details and terms" endpoint="/api/suppliers"
      canEdit={can('suppliers.edit')} empty={EMPTY} addLabel="Add supplier" newTitle="New supplier" editTitle="Edit supplier" searchKeys={['code', 'name', 'contactPerson', 'phone']}
      columns={[
        { key: 'code', label: 'Code' },
        { key: 'name', label: 'Name' },
        { key: 'contactPerson', label: 'Contact person' },
        { key: 'phone', label: 'Phone' },
        { key: 'paymentTermsDays', label: 'Payment terms', render: (r) => (r.paymentTermsDays ? t("{0} days", [r.paymentTermsDays]) : t("On delivery")) },
        { key: 'isActive', label: 'Status', render: (r) => <StatusChip active={r.isActive} /> },
      ]}
      fields={[
        { key: 'code', label: 'Supplier code', required: true },
        { key: 'name', label: 'Supplier name', required: true },
        { key: 'contactPerson', label: 'Contact person' },
        { key: 'phone', label: 'Phone' },
        { key: 'email', label: 'Email' },
        { key: 'vatNumber', label: 'VAT number' },
        { key: 'address', label: 'Address', full: true },
        { key: 'paymentTermsDays', label: 'Payment terms (days)', type: 'number', step: 1, hint: '0 = pay on delivery' },
        { key: 'notes', label: 'Notes', type: 'multiline', full: true },
        { key: 'isActive', label: 'Active', type: 'switch' },
      ]}
    />
  );
}
