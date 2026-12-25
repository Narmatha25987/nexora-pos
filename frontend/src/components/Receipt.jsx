import { createPortal } from 'react-dom';
import { describeChange, money } from '../pricing.js';
import { t, payLabel, locale } from '../i18n.js';

// Customer bill. Uses the same print area as the kitchen ticket; App shows one at a time.
export default function Receipt({ order, settings }) {
  if (!order?.payment) return null;
  const { totals, payment } = order;
  const row = (label, value) => <tr><td>{label}</td><td style={{ textAlign: 'right' }}>{value}</td></tr>;
  return createPortal(
    <div id="ticket">
      {settings.logo && <img src={settings.logo} alt="" style={{ display: 'block', maxWidth: '100%', maxHeight: 90, marginBottom: 6 }} />}
      <h2>{settings.shopName}</h2>
      {(settings.address || settings.phone || settings.vatNumber) && (
        <p style={{ whiteSpace: 'pre-line' }}>
          {[settings.address, settings.phone && t("Phone: {0}", [settings.phone]), settings.vatNumber && t("VAT No: {0}", [settings.vatNumber])].filter(Boolean).join('\n')}
        </p>
      )}
      <p>{t("Bill #")}{order.number} · {new Date(payment.paidAt).toLocaleString(locale())}<br />
        {order.type === 'TAKEAWAY' ? t("Takeaway") : t("Table {0}", [order.tableNo])}{order.customerName ? ` · ${order.customerName}` : ''}{order.paidByName ? <><br />{t("Cashier: {0}", [order.paidByName])}</> : null}</p>
      <table style={{ width: '100%' }}>
        <tbody>
          {order.lines.map((l) => (
            <tr key={l.id}>
              <td>{l.name} × {l.qty}{l.isFree ? t("(FREE)") : ''}{l.changes.map((c) => <div key={c.recipeItemId}>&nbsp;&nbsp;{describeChange(c)}</div>)}</td>
              <td style={{ textAlign: 'right', verticalAlign: 'top' }}>{money(l.unitPrice * l.qty, settings)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <hr />
      <table style={{ width: '100%' }}>
        <tbody>
          {row(t('Subtotal'), money(totals.subtotal, settings))}
          {totals.promoDiscount > 0 && row(t("Offers{0}", [(order.promos || []).filter((p) => p.amount > 0).length ? ` (${order.promos.filter((p) => p.amount > 0).map((p) => p.title).join(', ')})` : '']), `- ${money(totals.promoDiscount, settings)}`)}
          {totals.discount > 0 && row(order.discountReason ? t("Discount ({0})", [order.discountReason]) : order.discountPercent > 0 ? t("Discount ({0}%)", [order.discountPercent]) : t("Discount"), `- ${money(totals.discount, settings)}`)}
          {totals.pointsDiscount > 0 && row(t("Points used ({0})", [order.pointsRedeemed]), `- ${money(totals.pointsDiscount, settings)}`)}
          {row(`${settings.taxName} (${settings.taxPercent}%)`, money(totals.tax, settings))}
          {row(<b>{t("Total")}</b>, <b>{money(totals.total, settings)}</b>)}
          {payment.method === 'split'
            ? (payment.splits || []).map((p, i) => row(`${t('Payment')}: ${payLabel(p.method).toUpperCase()}`, money(p.amount, settings)))
            : row(t('Payment'), payment.method === 'credit' ? t('CREDIT (owed)') : payLabel(payment.method).toUpperCase())}
          {['cash', 'split'].includes(payment.method) && payment.change > 0 && row(t('Received'), money(payment.received, settings))}
          {payment.method === 'cash' && payment.change <= 0 && row(t('Received'), money(payment.received, settings))}
          {['cash', 'split'].includes(payment.method) && row(t('Change'), money(payment.change, settings))}
          {payment.reference && row(t('Reference'), payment.reference)}
        </tbody>
      </table>
      {order.pointsEarned > 0 && <p>{t("Points earned:")} {order.pointsEarned}{order.pointsBalance != null ? (" " + t("· Balance: {0}", [order.pointsBalance])) : ''}</p>}
      <p style={{ whiteSpace: 'pre-line', textAlign: 'center', fontWeight: 700, fontSize: '1.15em', marginTop: 14 }}>{settings.receiptFooter || t("Thank you!")}</p>
    </div>,
    document.body,
  );
}
