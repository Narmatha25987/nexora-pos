import { useState } from 'react';
import { Box, Button, Stack, Typography } from '@mui/material';
import UploadIcon from '@mui/icons-material/Upload';
import DeleteOutlineIcon from '@mui/icons-material/DeleteOutline';
import { t } from '../i18n.js';

const MAX_LENGTH = 90000; // the server's limit for the stored text

// Any picture is shrunk to bill size on a white background, so a large photo does not slow the till.
async function toLogo(file) {
  const picture = await createImageBitmap(file);
  const scale = Math.min(1, 360 / picture.width, 180 / picture.height);
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(picture.width * scale));
  canvas.height = Math.max(1, Math.round(picture.height * scale));
  const pen = canvas.getContext('2d');
  pen.fillStyle = '#fff';
  pen.fillRect(0, 0, canvas.width, canvas.height);
  pen.drawImage(picture, 0, 0, canvas.width, canvas.height);
  const png = canvas.toDataURL('image/png');
  return png.length <= MAX_LENGTH ? png : canvas.toDataURL('image/jpeg', 0.85);
}

export default function LogoField({ value, onChange }) {
  const [error, setError] = useState('');
  const pick = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = ''; // so the same file can be picked again
    if (!file) return;
    try {
      onChange(await toLogo(file));
      setError('');
    } catch {
      setError(t("This file is not a picture that can be used. Choose a PNG or JPG."));
    }
  };

  return (
    <Box sx={{ mb: 2 }}>
      <Typography variant="body2" fontWeight={700} sx={{ mb: 0.75 }}>{t("Logo on the bill")}</Typography>
      <Stack direction="row" alignItems="center" spacing={2}>
        <Box sx={{ width: 160, height: 80, flexShrink: 0, borderRadius: 2, border: '1px dashed', borderColor: 'divider', bgcolor: '#fff', display: 'grid', placeItems: 'center', p: 0.5 }}>
          {value
            ? <Box component="img" src={value} alt={t("Logo on the bill")} sx={{ maxWidth: '100%', maxHeight: 70 }} />
            : <Typography variant="caption" sx={{ color: '#667085' }}>{t("No logo")}</Typography>}
        </Box>
        <Box>
          <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
            <Button component="label" variant="outlined" startIcon={<UploadIcon />}>
              {value ? t("Change logo") : t("Upload logo")}
              <input type="file" accept="image/png,image/jpeg,image/webp" hidden onChange={pick} />
            </Button>
            {value && <Button color="error" startIcon={<DeleteOutlineIcon />} onClick={() => onChange('')}>{t("Remove logo")}</Button>}
          </Stack>
          <Typography variant="caption" color="text.secondary" display="block" sx={{ mt: 0.75 }}>{t("PNG or JPG. A wide logo on a white background prints best.")}</Typography>
          {error && <Typography variant="caption" color="error" display="block">{error}</Typography>}
        </Box>
      </Stack>
    </Box>
  );
}
