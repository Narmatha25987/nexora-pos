import MasterPage, { StatusChip } from '../components/MasterPage.jsx';

const EMPTY = { name: '', percent: '', isActive: true };

export default function DiscountsPage({ can = () => true }) {
  return (
    <MasterPage
      title="Discount Presets" subtitle="Ready-made discount percentages the cashier can pick, such as staff or sample discounts." endpoint="/api/discount-presets"
      canEdit={can('discounts.edit')} empty={EMPTY} addLabel="Add discount" newTitle="New discount" editTitle="Edit discount" searchKeys={['name']}
      columns={[
        { key: 'name', label: 'Name' },
        { key: 'percent', label: 'Percentage', align: 'right', render: (r) => `${r.percent}%` },
        { key: 'isActive', label: 'Status', render: (r) => <StatusChip active={r.isActive} /> },
      ]}
      fields={[
        { key: 'name', label: 'Name', required: true, full: true, hint: 'Shown to the cashier. Example: Staff Discount 30%' },
        { key: 'percent', label: 'Percentage', type: 'number', step: 'any', min: 0.01, required: true, hint: 'More than 0, up to 100.' },
        { key: 'isActive', label: 'Active', type: 'switch', hint: 'A switched-off discount is hidden from the cashier.' },
      ]}
      toBody={(f) => ({ ...f, percent: Number(f.percent) })}
    />
  );
}
