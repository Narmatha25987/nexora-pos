import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert, Box, Button, Chip, CircularProgress, Dialog, DialogActions, DialogContent, DialogTitle,
  InputAdornment, Paper, Snackbar, Stack, TextField, ToggleButton, ToggleButtonGroup, Typography, useMediaQuery,
} from '@mui/material';
import SearchIcon from '@mui/icons-material/Search';
import PrintIcon from '@mui/icons-material/Print';
import SoupKitchenIcon from '@mui/icons-material/SoupKitchen';
import BlockIcon from '@mui/icons-material/Block';
import PercentIcon from '@mui/icons-material/Percent';
import NoteAltIcon from '@mui/icons-material/NoteAlt';
import HomeIcon from '@mui/icons-material/Home';
import { api } from './api.js';
import CartPanel from './components/CartPanel.jsx';
import CashDesk, { OpenShiftDialog } from './components/CashDesk.jsx';
import CustomerDialog from './components/CustomerDialog.jsx';
import PaymentDialog from './components/PaymentDialog.jsx';
import Receipt from './components/Receipt.jsx';
import TableGrid, { ordersAt } from './components/TableGrid.jsx';
import TableActionsDialog from './components/TableActionsDialog.jsx';
import SplitBillDialog from './components/SplitBillDialog.jsx';
import TableOrdersDialog from './components/TableOrdersDialog.jsx';
import CustomizeDrawer from './components/CustomizeDrawer.jsx';
import KitchenTicket from './components/KitchenTicket.jsx';
import OrdersView from './components/OrdersView.jsx';
import ProductTile from './components/ProductTile.jsx';
import SplashScreen from './components/SplashScreen.jsx';
import { useApproval, useAsk, needsApproval } from './components/useDialogs.jsx';
import { cartTotals, defaultQuantities, hasChoices, money, priceItem, productSoldOut } from './pricing.js';
import { t } from './i18n.js';

// Stays mounted while the master screens are open, so the current order is not lost.
// The sidebar chooses the view ('POS', 'Orders' or 'Tables'); this screen asks for another one through onView.
// can('orders.pay') etc. says what the logged-in person may do (the server checks again).
export default function App({ active, view, onView, onLogout, can = () => true }) {
  const setView = onView;
  const [menu, setMenu] = useState(null);
  // On a phone or small tablet the menu and the order cannot sit side by side, so one is shown at a time.
  const narrow = useMediaQuery('(max-width:899px)');
  const [pane, setPane] = useState('menu');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [categoryId, setCategoryId] = useState(null);
  const [search, setSearch] = useState('');
  const [lines, setLines] = useState([]);
  const [discountPercent, setDiscountPercent] = useState(0);
  const [discountAmount, setDiscountAmount] = useState(0); // fixed money discount (used when no percentage)
  const [discountPreset, setDiscountPreset] = useState(null); // { id, name } when a ready-made discount was picked
  const [presets, setPresets] = useState([]);
  const [note, setNote] = useState('');
  const [orderType, setOrderType] = useState('DINE_IN');
  const [tableNo, setTableNo] = useState('');
  const [sent, setSent] = useState(null); // the saved order once it has gone to the kitchen
  const [sending, setSending] = useState(false);
  const [orders, setOrders] = useState([]);
  const [drawer, setDrawer] = useState(null); // { product, line? }
  const [dialog, setDialog] = useState(null); // { type: 'discount' | 'note' | 'void', value }
  const [discountToken, setDiscountToken] = useState(null); // a manager's approval of the discount on this order
  const [askApproval, approvalNode] = useApproval(can);
  const [ask, askNode] = useAsk();
  const [ticket, setTicket] = useState(null);
  const [customer, setCustomer] = useState(null);
  const [heldId, setHeldId] = useState(null); // set while a resumed held order is on screen
  const [picker, setPicker] = useState(null); // 'table' | 'customer'
  const [paying, setPaying] = useState(false);
  const [amending, setAmending] = useState(null); // the sent order being changed
  const [bill, setBill] = useState(null);
  const [orderFilter, setOrderFilter] = useState('Kitchen');
  const [shiftInfo, setShiftInfo] = useState(null); // { shift, hasPin } once loaded; shift is null until it is opened
  const [homeOpen, setHomeOpen] = useState(false);
  const [shiftSkipped, setShiftSkipped] = useState(false); // "Use another menu": hides the Open shift window until payment is tried or POS is opened again
  useEffect(() => { if (!active) setShiftSkipped(false); }, [active]);
  const [couponCode, setCouponCode] = useState('');
  const [offers, setOffers] = useState({ promoDiscount: 0, applied: [], freeItems: [] }); // preview of the offers on the unsent cart
  const nextKey = useRef(1);

  const load = () => {
    setError('');
    api('/api/menu').then(setMenu).catch((e) => setError(e.message));
  };
  // Reload on return so recipe changes show at once.
  useEffect(() => { if (active) load(); }, [active]);
  const needsShift = can('shift.operate');
  const loadShift = useCallback(() => (needsShift ? api('/api/shifts/current').then(setShiftInfo).catch(() => {}) : Promise.resolve()), [needsShift]);
  useEffect(() => { if (active) loadShift(); }, [active, loadShift]);

  const loadOrders = useCallback(() => {
    api('/api/orders').then((list) => {
      setOrders(list);
      setSent((current) => (current ? list.find((o) => o.id === current.id) || current : null));
    }).catch((e) => setMessage(e.message));
  }, []);
  const [busyTable, setBusyTable] = useState(null); // the busy table tapped on the Tables screen
  const [busyPick, setBusyPick] = useState(null);
  const [tableView, setTableView] = useState(null); // the table whose orders are shown in a popup
  const [splitting, setSplitting] = useState(null); // the order whose bill is being split
  // Kitchen status is refreshed while it matters.
  useEffect(() => {
    loadOrders(); // once at start too, for the held count and table status
    if (view === 'POS' && !sent) return undefined;
    const timer = setInterval(loadOrders, 8000);
    return () => clearInterval(timer);
  }, [view, sent?.id, loadOrders]);

  // Offers are priced on the server (which prices the order again when it is saved); this is only the preview.
  useEffect(() => {
    if (sent || lines.length === 0) { setOffers((o) => (o.promoDiscount || o.applied.length ? { promoDiscount: 0, applied: [], freeItems: [] } : o)); return undefined; }
    let live = true;
    const timer = setTimeout(() => {
      api('/api/offers/preview', { method: 'POST', body: JSON.stringify({ couponCode, lines: lines.map((l) => ({ productId: l.productId, qty: l.qty, unitPrice: l.unitPrice })) }) })
        .then((o) => { if (live) setOffers(o); }).catch(() => {});
    }, 250);
    return () => { live = false; clearTimeout(timer); };
  }, [lines, couponCode, sent]);

  useEffect(() => {
    if (!ticket && !bill) return;
    // The logo must be ready before printing, or the first bill can come out without it.
    const logo = document.querySelector('#ticket img');
    (logo ? logo.decode().catch(() => {}) : Promise.resolve()).then(() => window.print());
  }, [ticket, bill]);
  // Only one thing is on paper at a time.
  const printKot = (order) => { setBill(null); setTicket({ ...order }); };
  const printBill = (order) => { setTicket(null); setBill({ ...order }); };

  const allProducts = menu?.categories.flatMap((c) => c.products) || [];

  const addLine = (product, { quantities = defaultQuantities(product.recipe), modifierIds = [], instructions = '' } = {}) => {
    const { changes, unitPrice } = priceItem(product, quantities, modifierIds, menu.settings.decimals);
    const signature = JSON.stringify([product.id, changes, instructions]);
    const key = nextKey.current++;
    setLines((prev) => (prev.some((l) => l.signature === signature)
      ? prev.map((l) => (l.signature === signature ? { ...l, qty: l.qty + 1 } : l))
      : [...prev, { key, signature, productId: product.id, name: product.name, qty: 1, quantities, modifierIds, instructions, changes, unitPrice, customizable: hasChoices(product) }]));
  };

  const pick = (product) => {
    if (sent) {
      const changeable = !sent.payment && ['NEW', 'IN_PREPARATION'].includes(sent.status);
      setMessage(changeable ? t("This order is already in the kitchen. Tap \"Add or change items\" below the order, or \"+ New order\" for a separate bill.") : t("This order is already in the kitchen. Tap \"+ New\" to start another."));
      return;
    }
    if (productSoldOut(product)) { setMessage(t("{0} is sold out.", [product.name])); return; }
    if (hasChoices(product)) setDrawer({ product });
    else addLine(product);
  };

  const saveDrawer = (choice) => {
    const { product, line } = drawer;
    if (!line) addLine(product, choice);
    else {
      const { changes, unitPrice } = priceItem(product, choice.quantities, choice.modifierIds, menu.settings.decimals);
      const signature = JSON.stringify([product.id, changes, choice.instructions]);
      setLines((prev) => prev.map((l) => (l.key === line.key ? { ...l, ...choice, changes, unitPrice, signature } : l)));
    }
    setDrawer(null);
  };

  // A barcode scanner types the code and presses Enter.
  const scan = (code) => {
    const value = code.trim().toLowerCase();
    if (!value) return false;
    const product = allProducts.find((p) => p.barcode?.toLowerCase() === value || p.sku.toLowerCase() === value);
    if (product) { setView('POS'); pick(product); }
    return Boolean(product);
  };
  const scanRef = useRef(scan);
  scanRef.current = scan;
  const activeRef = useRef(active);
  activeRef.current = active;
  useEffect(() => {
    let buffer = '';
    let last = 0;
    const onKey = (e) => {
      if (!activeRef.current || e.target.closest('input, textarea, [role="dialog"], .MuiDrawer-root')) return;
      if (Date.now() - last > 100) buffer = '';
      last = Date.now();
      if (e.key === 'Enter') {
        if (buffer.length > 3) { e.preventDefault(); if (!scanRef.current(buffer)) setMessage(t("No product for barcode {0}", [buffer])); }
        buffer = '';
      } else if (e.key.length === 1) buffer += e.key;
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  if (error) return <Box p={3}><Alert severity="error" action={<Button onClick={load}>{t("Retry")}</Button>}>{error}</Alert></Box>;
  if (!menu) return <SplashScreen fullScreen={false} delay={0} />;

  const { settings } = menu;
  const totals = sent ? sent.totals : (() => {
    const t = cartTotals(lines, discountPercent, settings.taxPercent, settings.decimals, { promo: offers.promoDiscount, amount: discountAmount });
    return { ...t, promoDiscount: t.promo, pointsDiscount: 0 };
  })();
  const term = search.trim().toLowerCase();
  const products = term
    ? allProducts.filter((p) => `${p.name} ${p.sku} ${p.barcode || ''}`.toLowerCase().includes(term))
    : menu.categories.find((c) => c.id === categoryId)?.products || allProducts;

  const newOrder = () => {
    setLines([]); setDiscountPercent(0); setDiscountAmount(0); setDiscountPreset(null); setNote(''); setTableNo(''); setOrderType('DINE_IN'); setSent(null); setView('POS');
    setCustomer(null); setHeldId(null); setAmending(null); setCouponCode(''); setDiscountToken(null);
  };

  const orderBody = (extra) => JSON.stringify({
    type: orderType, tableNo: orderType === 'DINE_IN' ? tableNo : '', note, discountPercent, discountAmount, discountPresetId: discountPreset?.id, lines,
    customerId: customer?.id, heldId, amendId: amending?.id, amendTotal: amending?.totals.total, couponCode, approvalToken: discountToken, ...extra,
  });

  // Saves the order. If the discount approval has run out (it lasts 30 minutes) a manager is asked again.
  const postOrder = async (extra) => {
    try {
      return await api('/api/orders', { method: 'POST', body: orderBody(extra) });
    } catch (e) {
      if (!needsApproval(e)) throw e;
      const token = await askApproval('discount', t("This order has a discount that needs a manager's approval."));
      if (token === undefined) throw e;
      setDiscountToken(token);
      return api('/api/orders', { method: 'POST', body: orderBody({ ...extra, approvalToken: token }) });
    }
  };

  const sendToKitchen = async () => {
    if (orderType === 'DINE_IN' && !tableNo) { setMessage(t("Choose a table first.")); setPicker('table'); return; }
    setSending(true);
    try {
      const order = await postOrder();
      setHeldId(null);
      setSent({ ...order, changed: Boolean(amending) });
      setAmending(null);
      setLines(order.lines.map((l) => ({ ...l, key: l.id })));
      setMessage(amending ? t("Order #{0} changed. Print the new kitchen ticket.", [order.number]) : t("Order #{0} sent to the kitchen.", [order.number]));
      loadOrders();
    } catch (e) {
      setMessage(e.message);
    } finally {
      setSending(false);
    }
  };

  const holdOrder = async () => {
    setSending(true);
    try {
      const order = await postOrder({ hold: true });
      newOrder();
      loadOrders();
      setMessage(t("Order #{0} is on hold.", [order.number]));
    } catch (e) {
      setMessage(e.message);
    } finally {
      setSending(false);
    }
  };

  // Puts a saved order back into the editable cart, repriced against today's recipes.
  const loadIntoCart = (order) => {
    let changed = false;
    const restored = [];
    for (const l of order.lines) {
      if (l.isFree) continue; // free gifts are added again by the offer
      const product = allProducts.find((p) => p.id === l.productId);
      if (!product) { changed = true; continue; }
      let quantities = Object.fromEntries(l.changes.filter((c) => !c.optionId).map((c) => [c.recipeItemId, c.finalQty]));
      // Options that have since been removed are dropped; a missing "must pick" choice is caught when the order is sent.
      const offered = new Set((product.modifierGroups || []).flatMap((g) => g.options.map((o) => o.id)));
      const chosen = l.changes.filter((c) => c.optionId).map((c) => c.optionId);
      let modifierIds = chosen.filter((id) => offered.has(id));
      if (modifierIds.length !== chosen.length) changed = true;
      let result;
      try {
        result = priceItem(product, quantities, modifierIds, menu.settings.decimals, { strict: false });
      } catch {
        // The recipe, stock or choices changed while the order was on hold.
        changed = true;
        quantities = defaultQuantities(product.recipe);
        modifierIds = [];
        try { result = priceItem(product, quantities, modifierIds, menu.settings.decimals, { strict: false }); } catch { continue; }
      }
      restored.push({
        key: nextKey.current++, signature: JSON.stringify([product.id, result.changes, l.instructions]), productId: product.id,
        name: product.name, qty: l.qty, quantities, modifierIds, instructions: l.instructions, ...result, customizable: hasChoices(product),
      });
    }
    setSent(null); setLines(restored); setOrderType(order.type); setTableNo(order.tableNo || '');
    setNote(order.note || ''); setDiscountPercent(order.discountPercent); setDiscountAmount(order.discountAmount || 0); setDiscountPreset(order.discountPresetId ? { id: order.discountPresetId, name: order.discountReason } : null); setCouponCode(order.couponCode || '');
    setCustomer(order.customerId ? { id: order.customerId, name: order.customerName } : null);
    setView('POS');
    if (changed) setMessage(t("Some items or ingredients are no longer as ordered. Please check the order."));
  };

  const resume = (order) => {
    if (!sent && lines.length > 0 && heldId !== order.id) { setMessage(t("Hold or clear the current order first.")); return; }
    setAmending(null); setHeldId(order.id);
    loadIntoCart(order);
  };

  // Copies a cancelled order into a new one. The old record is left as it is; discounts, coupon and
  // table are not copied, and prices are today's.
  const orderAgain = (order) => {
    if (!sent && lines.length > 0) { setMessage(t("Hold or clear the current order first.")); return; }
    const out = (l) => !l.isFree && allProducts.some((p) => p.id === l.productId && productSoldOut(p));
    const soldOutNames = [...new Set(order.lines.filter(out).map((l) => l.name))];
    newOrder();
    loadIntoCart({ ...order, lines: order.lines.filter((l) => !out(l)), tableNo: '', discountPercent: 0, discountAmount: 0, discountPresetId: null, couponCode: '' });
    if (soldOutNames.length) setMessage(t("{0} is sold out.", [soldOutNames.join(', ')]));
  };

  // Back to the ingredients: nothing changes in the kitchen until the change is sent or billed.
  const changeOrder = () => {
    setAmending(sent); setHeldId(null);
    loadIntoCart(sent);
  };
  const discardChanges = () => { showOrder(amending); setAmending(null); };

  const showOrder = (order) => {
    setSent(order); setHeldId(null); setCustomer(null); setLines(order.lines.map((l) => ({ ...l, key: l.id })));
  };

  const openPayment = () => {
    if (!can('orders.pay')) { setMessage(t("You do not have permission to take payment.")); return; }
    if (needsShift && shiftInfo && !shiftInfo.shift) { setShiftSkipped(false); return; } // the shift is still needed to take payment
    if (!sent && orderType === 'DINE_IN' && !tableNo) { setMessage(t("Choose a table first.")); setPicker('table'); return; }
    setPaying(true);
  };

  const payFromOrders = (order) => {
    if (!can('orders.pay')) { setMessage(t("You do not have permission to take payment.")); return; }
    if (!sent && lines.length > 0) { setMessage(t("Hold or clear the current order first.")); return; }
    showOrder(order);
    setPaying(true);
  };

  // An unsent order goes to the kitchen first, then the payment is recorded against it.
  const pay = async ({ print, ...payment }) => {
    setSending(true);
    try {
      let order = sent;
      if (!order) {
        order = await postOrder();
        showOrder({ ...order, changed: Boolean(amending) });
        setAmending(null);
      }
      const paid = await api(`/api/orders/${order.id}/payment`, {
        method: 'POST', body: JSON.stringify({ customerId: customer?.id, ...payment }),
      });
      setSent(paid);
      setPaying(false);
      setMessage(t("Bill #{0} saved.", [paid.number]));
      if (print) printBill(paid);
      loadOrders();
    } catch (e) {
      setMessage(e.message);
    } finally {
      setSending(false);
    }
  };

  // A busy table may be the same guests ordering again, or a wrong tap that would mix two bills, so ask.
  const chooseTable = (number, open) => {
    const others = open.filter((o) => o.id !== heldId && o.id !== amending?.id);
    setPicker(null);
    if (others.length && number !== tableNo) setBusyPick({ number, orders: others });
    else setTableNo(number);
  };

  const tableMoved = (from, to) => {
    setBusyTable(null);
    if (!sent && tableNo === from) setTableNo(to); // a resumed or changed order still in the cart
    loadOrders();
    setMessage(t("Table {0} moved to table {1}.", [from, to]));
  };

  const tableMerged = (from, to, { order, mergedIds }) => {
    setBusyTable(null);
    // A cart showing one of these orders is out of date now, and saving it would undo the merge.
    const affected = [order.id, ...mergedIds];
    if ([sent?.id, amending?.id].some((id) => affected.includes(id))) { setAmending(null); newOrder(); setView('Tables'); }
    else if (!sent && tableNo === from) setTableNo(to);
    loadOrders();
    setMessage(t("Table {0} merged into table {1}: order #{2}.", [from, to, order.number]));
  };

  const billSplit = ({ order, newOrder: created }) => {
    setSplitting(null);
    // A cart showing this order still lists the moved items, so it is cleared.
    if ([sent?.id, amending?.id].includes(order.id)) { setAmending(null); newOrder(); setView('Orders'); }
    loadOrders();
    setMessage(t("Bill #{0} split. New bill #{1}.", [order.number, created.number]));
  };

  const setStatus = async (order, status, extra) => {
    try {
      const updated = await api(`/api/orders/${order.id}/status`, { method: 'PATCH', body: JSON.stringify({ status, ...extra }) });
      setSent((current) => (current?.id === updated.id ? updated : current));
    } catch (e) {
      setMessage(e.message);
    }
    loadOrders();
  };

  // A cashier's discount needs a manager's PIN; a manager gives it straight away.
  const approveDiscount = async (apply, size) => {
    if (size > 0) {
      const token = await askApproval('discount', t("A discount needs a manager's approval."));
      if (token === undefined) return;
      setDiscountToken(token);
    } else {
      setDiscountToken(null);
    }
    apply();
  };

  const refundOrder = async (order) => {
    const reason = await ask({ title: t("Refund bill #{0}?", [order.number]), message: t("The whole bill is cancelled and the money is paid back to the customer."), reasonLabel: t("Reason for the refund"), confirmLabel: t("Refund"), danger: true });
    if (!reason) return;
    const token = await askApproval('refund', t("Refund bill #{0}.", [order.number]));
    if (token === undefined) return;
    try {
      const r = await api(`/api/orders/${order.id}/refund`, { method: 'POST', body: JSON.stringify({ reason, approvalToken: token }) });
      setMessage(r.cashBack > 0 ? t("Refunded. Pay back {0} from the drawer.", [money(r.cashBack, settings)]) : t("Refunded."));
      if (sent?.id === order.id) newOrder();
      loadShift();
    } catch (e) {
      setMessage(e.message);
    }
    loadOrders();
  };

  const cancelHeld = async (order) => {
    const reason = await ask({ title: t("Cancel held order #{0}?", [order.number]), reasonLabel: t("Reason"), confirmLabel: t("Cancel order"), danger: true });
    if (reason) setStatus(order, 'CANCELLED', { reason });
  };

  const confirm = async () => {
    if (dialog.type === 'discount') {
      const n = Math.max(0, Number(dialog.value) || 0);
      const mode = dialog.mode;
      setDialog(null);
      await approveDiscount(() => {
        if (mode === 'amount') { setDiscountAmount(n); setDiscountPercent(0); } else { setDiscountPercent(Math.min(100, n)); setDiscountAmount(0); }
        setDiscountPreset(null);
      }, n);
      return;
    }
    if (dialog.type === 'note') setNote(dialog.value.trim());
    if (dialog.type === 'coupon') setCouponCode(dialog.value.trim().toUpperCase());
    if (dialog.type === 'void') {
      if (sent) {
        const reason = String(dialog.value || '').trim();
        if (!reason) return;
        setDialog(null);
        // A bill that is on hold never reached the kitchen, so it needs no manager.
        const token = sent.status === 'HELD' ? null : await askApproval('void', t("Cancelling a sent order needs a manager's approval."));
        if (token === undefined) return;
        setStatus(sent, 'CANCELLED', { reason, approvalToken: token });
        return;
      }
      if (heldId) setStatus({ id: heldId }, 'CANCELLED', { reason: 'Cleared at the till' });
      newOrder();
    }
    if (dialog.type === 'new') newOrder(); // a resumed held order stays on hold
    setDialog(null);
  };

  const open = !sent && lines.length > 0;
  const cancellable = amending ? false : sent ? !sent.payment && ['NEW', 'IN_PREPARATION'].includes(sent.status) : lines.length > 0;
  const actions = [
    [t("Print"), <PrintIcon />, Boolean(sent), () => printKot(sent), t("Send to kitchen first")],
    [t("Kitchen"), <SoupKitchenIcon />, open && !sending && can('orders.create'), sendToKitchen, can('orders.create') ? (sent ? t("Already sent") : t("Add an item first")) : t("You do not have permission")],
    [t("Void"), <BlockIcon />, cancellable && can('orders.void'), () => setDialog({ type: 'void' }), can('orders.void') ? t("Nothing to void") : t("You do not have permission")],
    [t("Discount"), <PercentIcon />, open && can('orders.discount'), () => { api('/api/discount-presets').then(setPresets).catch(() => setPresets([])); setDialog({ type: 'discount', mode: discountAmount > 0 ? 'amount' : 'percent', value: discountPreset ? '' : String(discountAmount || discountPercent || '') }); }, can('orders.discount') ? t("Needs an unsent order") : t("You do not have permission")],
    [t("Notes"), <NoteAltIcon />, open, () => setDialog({ type: 'note', value: note }), sent ? t("Order already sent") : t("Add an item first")],
    [t("Home"), <HomeIcon />, needsShift, () => { loadShift(); setHomeOpen(true); }, t("You do not have permission")],
  ];

  return (
    <Box sx={{ height: '100%', display: 'grid', gridTemplateColumns: narrow ? 'minmax(0, 1fr)' : 'clamp(290px, 30%, 440px) 1fr', gridTemplateRows: narrow ? 'minmax(0, 1fr) auto' : 'minmax(0, 1fr)', gap: 1.5, p: 1.5 }}>
      <Box sx={{ order: 1, display: narrow && pane === 'order' ? 'none' : 'flex', flexDirection: 'column', gap: 1, minHeight: 0, minWidth: 0 }}>
        <Box sx={{ display: 'grid', gridTemplateColumns: narrow ? 'repeat(6, 66px)' : 'repeat(6, 1fr)', gap: 1, overflowX: narrow ? 'auto' : 'visible', flexShrink: 0 }}>
          {actions.map(([label, icon, enabled, onClick, why]) => (
            // A disabled button gets no mouse events, so the hint sits on a wrapper around it.
            <Box key={label} component="span" title={enabled ? label : `${label}: ${why}`} sx={{ display: 'block', minWidth: 0 }}>
            <Button
              fullWidth variant="contained" onClick={onClick || undefined} disabled={!enabled}
              sx={(theme) => ({
                flexDirection: 'column', height: 64, minWidth: 0, px: 0.5, fontSize: { xs: 12, lg: 14 }, borderRadius: 3.5, fontWeight: 700,
                backgroundImage: `linear-gradient(160deg, ${theme.palette.primary.light}, ${theme.palette.primary.main} 55%, ${theme.palette.primary.dark})`,
                boxShadow: `0 8px 16px -8px ${theme.palette.primary.main}, 0 0 0 1px rgba(0,0,0,.04)`,
                '&:hover': { transform: 'translateY(-2px)', boxShadow: `0 14px 22px -10px ${theme.palette.primary.main}` },
                '&.Mui-disabled': { backgroundImage: 'none', boxShadow: 'none' },
              })}
            >
              {icon}{label}
            </Button>
            </Box>
          ))}
        </Box>

        {view === 'POS' && (
          <>
            <TextField
              placeholder={t("Search products or scan barcode")} value={search} size="small"
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && scan(search)) setSearch(''); }}
              sx={{ bgcolor: 'background.paper', borderRadius: 1 }}
              slotProps={{ input: { endAdornment: <InputAdornment position="end"><SearchIcon /></InputAdornment> } }}
            />
            <Stack direction="row" spacing={1} sx={{ overflowX: 'auto', flexShrink: 0, pb: 0.5 }}>
              {[{ id: null, name: t("All") }, ...menu.categories].map((c) => (
                <Chip
                  key={c.name} label={c.name} clickable color={categoryId === c.id && !term ? 'primary' : 'default'}
                  onClick={() => { setCategoryId(c.id); setSearch(''); }}
                  sx={{ height: 44, px: 1, borderRadius: 2, fontWeight: 700, flexShrink: 0, ...(categoryId !== c.id || term ? { bgcolor: 'background.paper' } : {}) }}
                />
              ))}
            </Stack>
          </>
        )}

        <Box sx={{ flex: 1, minHeight: 0, overflowY: 'auto' }}>
          {view === 'POS' ? (
            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: 'repeat(3, minmax(0, 1fr))', md: 'repeat(4, minmax(0, 1fr))', lg: 'repeat(6, minmax(0, 1fr))' }, gap: 1.25, alignContent: 'start' }}>
              {products.map((p) => <ProductTile key={p.id} product={p} settings={settings} onClick={() => pick(p)} />)}
              {products.length === 0 && <Typography color="text.secondary">{t("No products found.")}</Typography>}
            </Box>
          ) : view === 'Tables' ? (
            <TableGrid
              count={settings.tableCount} orders={orders} selected={sent ? sent.tableNo : tableNo}
              onPick={(number, open) => {
                if (open.length) {
                  if (can('orders.create')) setBusyTable({ number, open });
                  else setTableView(number);
                  return;
                }
                if (sent) newOrder();
                setOrderType('DINE_IN'); setTableNo(number); setView('POS');
              }}
            />
          ) : (
            <OrdersView onSplit={setSplitting}
              orders={orders} settings={settings} filter={orderFilter} onFilter={setOrderFilter}
              onStatus={(o, status) => (status === 'CANCELLED' ? cancelHeld(o) : setStatus(o, status))} onRefund={refundOrder} can={can} onPrint={printKot} onResume={resume} onReorder={orderAgain} onPay={payFromOrders} onBill={printBill}
            />
          )}
        </Box>

        <Button variant="contained" size="large" onClick={() => (open ? setDialog({ type: 'new' }) : newOrder())} sx={{ flexShrink: 0, py: 1.25 }}>{t("+ New order")}</Button>
      </Box>

      <Box sx={narrow ? { display: pane === 'order' ? 'flex' : 'none', minHeight: 0, minWidth: 0, '& > *': { flex: 1, minWidth: 0 } } : { display: 'contents' }}>
      <CartPanel
        lines={lines} totals={totals} settings={settings} discountPercent={sent ? sent.discountPercent : discountPercent} discountAmount={sent ? sent.discountAmount : discountAmount} discountReason={sent ? sent.discountReason : discountPreset?.name}
        note={note} sent={sent} orderType={sent ? sent.type : orderType} tableNo={sent ? sent.tableNo || '' : tableNo}
        customer={sent ? (sent.customerName ? { name: sent.customerName } : null) : customer}
        heldCount={orders.filter((o) => o.status === 'HELD').length} busy={sending}
        offers={sent ? { applied: sent.promos || [], freeItems: [] } : offers} couponCode={sent ? sent.couponCode : couponCode}
        onCoupon={() => setDialog({ type: 'coupon', value: couponCode })}
        onType={setOrderType} onTable={() => { loadOrders(); setPicker('table'); }} onCustomer={() => setPicker('customer')}
        onPay={openPayment} canPay={can('orders.pay')} onBill={() => printBill(sent)}
        amending={amending} onChangeOrder={changeOrder} onDiscardChanges={discardChanges}
        onHold={holdOrder} onHeld={() => { loadOrders(); setOrderFilter('Held'); setView('Orders'); }}
        onQty={(key, step) => setLines((prev) => prev.map((l) => (l.key === key ? { ...l, qty: l.qty + step } : l)).filter((l) => l.qty > 0))}
        onRemove={(key) => setLines((prev) => prev.filter((l) => l.key !== key))}
        onEdit={(line) => setDrawer({ product: allProducts.find((p) => p.id === line.productId), line })}
      />
      </Box>

      {narrow && (
        <Stack direction="row" spacing={1} sx={{ gridRow: 2 }}>
          <Button fullWidth size="large" variant={pane === 'menu' ? 'contained' : 'outlined'} onClick={() => setPane('menu')}>{t("Menu")}</Button>
          <Button fullWidth size="large" variant={pane === 'order' ? 'contained' : 'outlined'} onClick={() => setPane('order')}>
            {t("Order")} ({lines.reduce((n, l) => n + l.qty, 0)})
          </Button>
        </Stack>
      )}

      {/* Closed from view if the sidebar is used to open another screen. */}
      {drawer && active && (
        <CustomizeDrawer
          key={drawer.line?.key ?? `new-${drawer.product.id}`} {...drawer} settings={settings}
          onClose={() => setDrawer(null)} onSave={saveDrawer}
        />
      )}

      {tableView && active && (
        /* Anything that opens its own window closes this one first. */
        <TableOrdersDialog
          table={tableView} orders={ordersAt(orders, tableView)} settings={settings} can={can} onClose={() => setTableView(null)}
          onStatus={(o, status) => (status === 'CANCELLED' ? cancelHeld(o) : setStatus(o, status))}
          onSplit={(o) => { setTableView(null); setSplitting(o); }}
          onPay={(o) => { setTableView(null); payFromOrders(o); }}
          onResume={(o) => { setTableView(null); resume(o); }}
          onPrint={(o) => { setTableView(null); printKot(o); }}
          onBill={(o) => { setTableView(null); printBill(o); }}
          onRefund={(o) => { setTableView(null); refundOrder(o); }}
        />
      )}

      {splitting && <SplitBillDialog order={splitting} settings={settings} onDone={billSplit} onClose={() => setSplitting(null)} />}

      {busyTable && active && (
        <TableActionsDialog
          from={busyTable.number} count={settings.tableCount} orders={orders}
          onView={() => { setTableView(busyTable.number); setBusyTable(null); }}
          onMoved={tableMoved} onMerged={tableMerged} onClose={() => setBusyTable(null)}
        />
      )}

      {paying && (
        <PaymentDialog
          total={totals.total} totals={totals} discountPercent={sent ? sent.discountPercent : discountPercent} discountAmount={sent ? sent.discountAmount : discountAmount}
          customerId={sent ? sent.customerId : customer?.id} settings={settings} busy={sending} owing={sent?.payment?.method === 'credit'}
          hasCustomer={Boolean(sent ? sent.customerId || customer : customer)} onCustomer={() => setPicker('customer')}
          onClose={() => setPaying(false)} onPay={pay}
        />
      )}
      {picker === 'customer' && <CustomerDialog onClose={() => setPicker(null)} onPick={(c) => { setCustomer(c); setPicker(null); }} />}
      <Dialog open={Boolean(busyPick)} onClose={() => setBusyPick(null)} fullWidth maxWidth="xs">
        {busyPick && (
          <>
            <DialogTitle>{t("Table {0} already has an open bill", [busyPick.number])}</DialogTitle>
            <DialogContent>
              {busyPick.orders.map((o) => (
                <Typography key={o.id} fontWeight={700}>#{o.number} · {money(o.totals.total, settings)} · {t(o.payment ? 'Paid' : 'Unpaid')}</Typography>
              ))}
              <Typography color="text.secondary" mt={1}>{t("Add this order only if it is for the same guests.")}</Typography>
            </DialogContent>
            <DialogActions>
              <Button onClick={() => { setBusyPick(null); setPicker('table'); }}>{t("Choose another table")}</Button>
              <Button variant="contained" onClick={() => { setTableNo(busyPick.number); setBusyPick(null); }}>{t("Same guests, add order")}</Button>
            </DialogActions>
          </>
        )}
      </Dialog>

      <Dialog open={picker === 'table'} onClose={() => setPicker(null)} fullWidth maxWidth="sm">
        <DialogTitle>{t("Select table")}</DialogTitle>
        <DialogContent>
          <TableGrid count={settings.tableCount} orders={orders} selected={tableNo} onPick={chooseTable} />
        </DialogContent>
      </Dialog>

      <Dialog open={Boolean(dialog)} onClose={() => setDialog(null)} fullWidth maxWidth="xs">
        {dialog && (
          <Box component="form" onSubmit={(e) => { e.preventDefault(); confirm(); }}>
            <DialogTitle>{{ discount: t("Order discount"), note: t("Order note"), coupon: t("Coupon code"), new: t("Start a new order?"), void: sent ? t("Cancel order #{0}?", [sent.number]) : t("Clear this order?") }[dialog.type]}</DialogTitle>
            <DialogContent>
              {dialog.type === 'new' && <Typography>{heldId ? t("This order stays on hold as it was.") : t("Unsent items will be removed.")}</Typography>}
              {dialog.type === 'void' && <Typography>{sent ? t("The kitchen will see it as cancelled.") : t("All items, discount and note will be removed.")}</Typography>}
              {dialog.type === 'discount' && (
                <ToggleButtonGroup exclusive fullWidth size="small" color="secondary" value={dialog.mode} sx={{ mb: 1.5 }}
                  onChange={(_, mode) => mode && setDialog({ ...dialog, mode, value: '' })}>
                  <ToggleButton value="amount">{t("Amount")}</ToggleButton>
                  <ToggleButton value="percent">{t("Percent")}</ToggleButton>
                  <ToggleButton value="preset">{t("Predefined")}</ToggleButton>
                </ToggleButtonGroup>
              )}
              {dialog.type === 'discount' && dialog.mode === 'preset' && presets.length === 0 && (
                <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>{t("No ready-made discounts yet.")}</Typography>
              )}
              {dialog.type === 'discount' && dialog.mode === 'preset' && presets.length > 0 && (
                <Stack spacing={1} sx={{ mb: 1.5 }}>
                  {presets.map((p) => (
                    <Button
                      key={p.id} variant={discountPreset?.id === p.id ? 'contained' : 'outlined'} color="secondary" sx={{ justifyContent: 'space-between', py: 1 }}
                      onClick={() => { setDialog(null); approveDiscount(() => { setDiscountPercent(p.percent); setDiscountAmount(0); setDiscountPreset({ id: p.id, name: p.name }); }, p.percent); }}
                    ><span>{p.name}</span><b>{p.percent}%</b></Button>
                  ))}
                </Stack>
              )}
              {dialog.type === 'void' && sent && (
                <TextField autoFocus fullWidth margin="dense" label={t("Reason for cancelling")} value={dialog.value || ''} inputProps={{ maxLength: 200 }} onChange={(e) => setDialog({ ...dialog, value: e.target.value })} />
              )}
              {!['void', 'new'].includes(dialog.type) && !(dialog.type === 'discount' && dialog.mode === 'preset') && (
                <TextField
                  autoFocus fullWidth margin="dense" value={dialog.value}
                  label={{ discount: dialog.mode === 'amount' ? t("Discount amount") : t("Discount %"), coupon: t("Coupon code") }[dialog.type] || t("Note")}
                  type={dialog.type === 'discount' ? 'number' : 'text'} inputProps={dialog.type === 'discount' ? { min: 0, step: 'any', inputMode: 'decimal' } : undefined}
                  onChange={(e) => setDialog({ ...dialog, value: e.target.value })}
                />
              )}
            </DialogContent>
            <DialogActions>
              <Button onClick={() => setDialog(null)}>{t("Back")}</Button>
              <Button type="submit" variant="contained" disabled={dialog.type === 'void' && Boolean(sent) && !String(dialog.value || '').trim()}>{t("OK")}</Button>
            </DialogActions>
          </Box>
        )}
      </Dialog>

      {approvalNode}
      {askNode}
      <Snackbar open={Boolean(message)} message={message} autoHideDuration={4000} onClose={() => setMessage('')} anchorOrigin={{ vertical: 'top', horizontal: 'center' }} />
      <KitchenTicket order={ticket} />
      <Receipt order={bill} settings={settings} />
      {active && needsShift && shiftInfo && !shiftInfo.shift && !shiftSkipped && (
        <OpenShiftDialog settings={settings} onOpened={(shift) => setShiftInfo({ ...shiftInfo, shift })} onLogout={onLogout} onSkip={() => setShiftSkipped(true)} />
      )}
      <CashDesk
        open={homeOpen} onClose={() => setHomeOpen(false)} shift={shiftInfo?.shift} hasPin={Boolean(shiftInfo?.hasPin)} reload={loadShift}
        settings={settings} can={can} onRefreshMenu={load} onUnpaid={() => { loadOrders(); setOrderFilter('Unpaid'); setView('Orders'); }}
      />
    </Box>
  );
}
