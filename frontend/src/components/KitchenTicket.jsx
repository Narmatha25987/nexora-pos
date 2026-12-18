import { createPortal } from 'react-dom';
import { describeChange } from '../pricing.js';
import { t, locale } from '../i18n.js';

// Hidden on screen; the only thing on paper (see main.jsx print styles). No prices on a kitchen ticket.
export default function KitchenTicket({ order }) {
  if (!order) return null;
  return createPortal(
    <div id="ticket">
      <h2>{t("KOT - Order #")}{order.number}</h2>
      <p>{order.type === 'TAKEAWAY' ? t("TAKEAWAY") : t("TABLE {0}", [order.tableNo || '-'])} · {new Date(order.createdAt).toLocaleString(locale())}</p>
      {order.customerName && <p>{t("Customer:")} {order.customerName}</p>}
      {order.changed && <h2>{t("CHANGED ORDER - replaces the earlier ticket")}</h2>}
      {order.status === 'CANCELLED' && <h2>{t("CANCELLED")}</h2>}
      {order.lines.map((l) => (
        <div key={l.id}>
          <h3>{l.name} × {l.qty}{l.changes.length || l.instructions ? t("[CUSTOMIZED]") : ''}</h3>
          <ul>{l.changes.map((c) => <li key={c.recipeItemId}>{c.finalQty === 0 ? <b>{describeChange(c)}</b> : describeChange(c)}</li>)}</ul>
          {l.instructions && <p>{t("Instructions:")} {l.instructions}</p>}
        </div>
      ))}
      {order.note && <p>{t("Order note:")} {order.note}</p>}
    </div>,
    document.body,
  );
}
