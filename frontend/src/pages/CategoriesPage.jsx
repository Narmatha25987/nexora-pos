import { Chip } from '@mui/material';
import MasterPage, { StatusChip } from '../components/MasterPage.jsx';
import { t } from '../i18n.js';

const EMPTY = { name: '', parentId: '', isActive: true };

export default function CategoriesPage({ can = () => true }) {
  return (
    <MasterPage
      title="Categories & Subcategories" subtitle="Menu categories and subcategories" endpoint="/api/categories"
      canEdit={can('categories.edit') || can('products.edit')} empty={EMPTY} addLabel="Add category" newTitle="New category" editTitle="Edit category" searchKeys={['name', 'parentName']}
      toForm={(r) => ({ id: r.id, name: r.name, parentId: r.parentId ?? '', isActive: r.isActive, sortOrder: r.sortOrder, hasChildren: r.subcategories > 0 })}
      toBody={({ hasChildren, ...f }) => ({ ...f, parentId: f.parentId === '' ? null : f.parentId })}
      columns={[
        { key: 'name', label: 'Name', render: (r) => (r.parentId ? <span style={{ paddingInlineStart: 24 }}>↳ {r.name}</span> : <strong>{r.name}</strong>) },
        { key: 'parentName', label: 'Under', render: (r) => r.parentName || <Chip size="small" label={t("Main category")} /> },
        { key: 'products', label: 'Products', align: 'right' },
        { key: 'subcategories', label: 'Subcategories', align: 'right' },
        { key: 'isActive', label: 'Status', render: (r) => <StatusChip active={r.isActive} on="Shown on POS" off="Hidden" /> },
      ]}
      fields={[
        { key: 'name', label: 'Category name', required: true, full: true },
        {
          key: 'parentId', label: 'Under main category', type: 'select', full: true, disabled: (f) => f.hasChildren,
          hint: 'Leave empty for a main category. A category with subcategories stays a main category.',
          options: (rows, f) => [{ value: '', label: 'None (main category)' }, ...rows.filter((c) => !c.parentId && c.id !== f?.id).map((c) => ({ value: c.id, label: c.name, raw: true }))],
        },
        { key: 'isActive', label: 'Shown on the POS screen', type: 'switch' },
      ]}
    />
  );
}
