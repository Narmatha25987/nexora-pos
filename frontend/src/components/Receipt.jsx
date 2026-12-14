import { createPortal } from 'react-dom';
import { describeChange, money } from '../pricing.js';

// Customer bill. Uses the same print area as the kitchen ticket; App shows one at a time.
export default function Receipt({ order, settings }) {
  if (!order?.payment) return null;
  const { totals, payment } = order;
  const row = (label, value) => <tr><td>{label}</td><td style={{ textAlign: 'right' }}>{value}</td></tr>;
  return createPortal(
    <div id="ticket">
      <h2>{settings.shopName}</h2>
      <p>Bill #{order.number} · {new Date(payment.paidAt).toLocaleString('en-IN')}<br />
        {order.type === 'TAKEAWAY' ? 'Takeaway' : `Table ${order.tableNo}`}{order.customerName ? ` · ${order.customerName}` : ''}</p>
      <table style={{ width: '100%' }}>
        <tbody>
          {order.lines.map((l) => (
            <tr key={l.id}>
              <td>{l.name} × {l.qty}{l.changes.map((c) => <div key={c.recipeItemId}>&nbsp;&nbsp;{describeChange(c)}</div>)}</td>
              <td style={{ textAlign: 'right', verticalAlign: 'top' }}>{money(l.unitPrice * l.qty, settings)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <hr />
      <table style={{ width: '100%' }}>
        <tbody>
          {row('Subtotal', money(totals.subtotal, settings))}
          {totals.discount > 0 && row(`Discount (${order.discountPercent}%)`, `- ${money(totals.discount, settings)}`)}
          {row(`${settings.taxName} (${settings.taxPercent}%)`, money(totals.tax, settings))}
          {row(<b>Total</b>, <b>{money(totals.total, settings)}</b>)}
          {row('Payment', payment.method === 'credit' ? 'CREDIT (owed)' : payment.method.toUpperCase())}
          {payment.method === 'cash' && row('Received', money(payment.received, settings))}
          {payment.method === 'cash' && row('Change', money(payment.change, settings))}
          {payment.reference && row('Reference', payment.reference)}
        </tbody>
      </table>
      <p>Thank you!</p>
    </div>,
    document.body,
  );
}
