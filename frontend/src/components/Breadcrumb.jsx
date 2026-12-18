import { Breadcrumbs, Link, Typography } from '@mui/material';
import NavigateNextIcon from '@mui/icons-material/NavigateNext';
import { t } from '../i18n.js';

// crumbs: [{ label, onClick? }]. The last one is the current place and is not a link.
export default function Breadcrumb({ crumbs }) {
  return (
    <Breadcrumbs aria-label={t("Breadcrumb")} separator={<NavigateNextIcon sx={{ fontSize: 18, color: '#B5BCCB' }} />} sx={{ fontSize: 14, '& ol': { flexWrap: 'nowrap' }, '& li': { whiteSpace: 'nowrap' } }}>
      {crumbs.map((c, i) => (i === crumbs.length - 1 || !c.onClick
        ? <Typography key={c.label} fontSize={14} fontWeight={700} color="text.primary" aria-current={i === crumbs.length - 1 ? 'page' : undefined}>{t(c.label)}</Typography>
        : <Link key={c.label} component="button" type="button" underline="none" color="text.secondary" onClick={c.onClick} sx={{ fontSize: 14, fontWeight: 500, borderRadius: 1, px: 0.5, '&:hover': { color: 'primary.main', bgcolor: 'action.hover' } }}>{t(c.label)}</Link>))}
    </Breadcrumbs>
  );
}
