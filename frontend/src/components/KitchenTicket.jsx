import { createPortal } from 'react-dom';
import { describeChange } from '../pricing.js';

// Hidden on screen; the only thing on paper (see main.jsx print styles). No prices on a kitchen ticket.
export default function KitchenTicket({ order }) {
  if (!order) return null;
  return createPortal(
    <div id="ticket">
      <h2>KOT - Order #{order.number}</h2>
      <p>{order.type === 'TAKEAWAY' ? 'TAKEAWAY' : `TABLE ${order.tableNo || '-'}`} · {new Date(order.createdAt).toLocaleString('en-IN')}</p>
      {order.customerName && <p>Customer: {order.customerName}</p>}
      {order.changed && <h2>CHANGED ORDER - replaces the earlier ticket</h2>}
      {order.status === 'CANCELLED' && <h2>CANCELLED</h2>}
      {order.lines.map((l) => (
        <div key={l.id}>
          <h3>{l.name} × {l.qty}{l.changes.length || l.instructions ? '  [CUSTOMIZED]' : ''}</h3>
          <ul>{l.changes.map((c) => <li key={c.recipeItemId}>{c.finalQty === 0 ? <b>{describeChange(c)}</b> : describeChange(c)}</li>)}</ul>
          {l.instructions && <p>Instructions: {l.instructions}</p>}
        </div>
      ))}
      {order.note && <p>Order note: {order.note}</p>}
    </div>,
    document.body,
  );
}
