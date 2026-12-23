import { useState } from 'react';
import { Box, ButtonBase, Chip, Typography } from '@mui/material';
import TuneIcon from '@mui/icons-material/Tune';
import { hasChoices, money, productSoldOut } from '../pricing.js';
import { t } from '../i18n.js';

// "Butter Sourdough Croissant" -> "butter-sourdough-croissant"
export const photoName = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export default function ProductTile({ product, settings, onClick }) {
  const slug = photoName(product.name);
  const sources = [product.imageUrl, ...['jpg', 'jpeg', 'png', 'webp'].map((ext) => `/product-images/${slug}.${ext}`)]
    .filter(Boolean);
  const [index, setIndex] = useState(0);
  const customizable = hasChoices(product);
  const out = productSoldOut(product);

  return (
    <ButtonBase
      onClick={onClick} disabled={out}
      sx={{
        position: 'relative', bgcolor: 'background.paper', borderRadius: 3.5, overflow: 'hidden', flexDirection: 'column', alignItems: 'stretch',
        textAlign: 'center', border: '1px solid', borderColor: customizable && !out ? 'primary.main' : 'divider',
        boxShadow: '0 1px 2px rgba(16,24,40,.05), 0 4px 10px -4px rgba(16,24,40,.12)',
        transition: 'transform .18s ease, box-shadow .22s ease, border-color .2s ease',
        '&:hover': { transform: 'translateY(-3px)', boxShadow: '0 14px 24px -12px rgba(16,24,40,.35), 0 2px 6px rgba(16,24,40,.08)', borderColor: 'primary.main' },
        '&:active': { transform: 'scale(.97)' },
        '&.Mui-disabled': { opacity: 0.75 },
      }}
    >
      {/* 4:3 matches the 400 x 300 photos, so nothing is cropped. */}
      <Box sx={{ position: 'relative', width: '100%', aspectRatio: '4 / 3', bgcolor: 'var(--track)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        {index < sources.length ? (
          <Box
            component="img" src={sources[index]} alt="" loading="lazy" onError={() => setIndex(index + 1)}
            sx={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', filter: out ? 'grayscale(1)' : 'none' }}
          />
        ) : (
          <Typography variant="h4" fontWeight={700} color="secondary" sx={{ opacity: 0.35 }}>{product.name[0]}</Typography>
        )}
        <Chip
          size="small" label={out ? t("Sold out") : t("Available")} color={out ? 'error' : 'success'}
          sx={{ position: 'absolute', top: 6, left: 6, height: 20, fontSize: 11, fontWeight: 700 }}
        />
      </Box>
      <Box sx={{ height: 92, p: 0.75, display: 'flex', flexDirection: 'column', justifyContent: 'space-between', alignItems: 'center' }}>
        <Typography
          fontWeight={700} variant="body2" lineHeight={1.25}
          sx={{ display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}
        >
          {product.name}
        </Typography>
        <Typography color="primary" fontWeight={800}>{money(product.price, settings)}</Typography>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5, height: 18, color: 'secondary.main' }}>
          {customizable && (<><TuneIcon sx={{ fontSize: 14 }} /><Typography variant="caption" fontWeight={700}>{t("Customizable")}</Typography></>)}
        </Box>
      </Box>
    </ButtonBase>
  );
}
