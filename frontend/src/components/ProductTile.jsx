import { useState } from 'react';
import { Box, ButtonBase, Chip, Typography } from '@mui/material';
import TuneIcon from '@mui/icons-material/Tune';
import { money, soldOut } from '../pricing.js';
import { t } from '../i18n.js';

// "Butter Sourdough Croissant" -> "butter-sourdough-croissant"
export const photoName = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export default function ProductTile({ product, settings, onClick }) {
  const slug = photoName(product.name);
  const sources = [product.imageUrl, ...['jpg', 'jpeg', 'png', 'webp'].map((ext) => `/product-images/${slug}.${ext}`)]
    .filter(Boolean);
  const [index, setIndex] = useState(0);
  const customizable = product.recipe.length > 0;
  const out = soldOut(product.recipe);

  return (
    <ButtonBase
      onClick={onClick} disabled={out}
      sx={{
        bgcolor: 'background.paper', borderRadius: 3, overflow: 'hidden', flexDirection: 'column', alignItems: 'stretch',
        textAlign: 'center', border: '2px solid', borderColor: customizable && !out ? 'primary.main' : 'transparent',
        boxShadow: '0 2px 6px rgba(90,52,24,.14)', '&:active': { transform: 'scale(.97)' },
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
