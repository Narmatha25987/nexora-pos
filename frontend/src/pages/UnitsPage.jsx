import { Chip } from '@mui/material';
import MasterPage, { StatusChip } from '../components/MasterPage.jsx';
import { t } from '../i18n.js';

const KINDS = [
  { value: 'WEIGHT', label: 'Weight' }, { value: 'VOLUME', label: 'Volume' }, { value: 'COUNT', label: 'Count' }, { value: 'OTHER', label: 'Other' },
];
const EMPTY = { code: '', name: '', kind: 'WEIGHT', factor: 1, isBase: false, isActive: true };
const kindLabel = (k) => t(KINDS.find((x) => x.value === k)?.label || k);

export default function UnitsPage({ can = () => true }) {
  return (
    <MasterPage
      title="Units of Measurement (UOM)" subtitle="Units and conversion factors" endpoint="/api/units"
      canEdit={can('uom.edit')} empty={EMPTY} addLabel="Add unit" newTitle="New unit" editTitle="Edit unit" searchKeys={['code', 'name']}
      columns={[
        { key: 'code', label: 'Code' },
        { key: 'name', label: 'Name' },
        { key: 'kind', label: 'Measures', render: (r) => kindLabel(r.kind) },
        { key: 'factor', label: 'Conversion', render: (r, rows) => (r.kind === 'OTHER' ? '-' : r.isBase ? <Chip size="small" color="secondary" label={t("Base unit")} /> : `1 ${r.code} = ${r.factor} ${rows.find((x) => x.kind === r.kind && x.isBase)?.code || ''}`) },
        { key: 'isActive', label: 'Status', render: (r) => <StatusChip active={r.isActive} /> },
      ]}
      fields={[
        { key: 'code', label: 'Unit code', required: true, hint: 'Example: kg, ml, pcs' },
        { key: 'name', label: 'Unit name', required: true },
        { key: 'kind', label: 'What it measures', type: 'select', options: KINDS, required: true },
        { key: 'factor', label: 'How many base units in one', type: 'number', step: 'any', min: 0.000001, show: (f) => !f.isBase && f.kind !== 'OTHER', required: true, hint: 'Kilogram = 1000 grams' },
        { key: 'isBase', label: 'Base unit of its kind', type: 'switch', show: (f) => f.kind !== 'OTHER', hint: 'The smallest unit others are measured against.' },
        { key: 'isActive', label: 'Active', type: 'switch' },
      ]}
    />
  );
}
