import { useState } from 'react';
import { IconButton, InputAdornment, TextField } from '@mui/material';
import VisibilityIcon from '@mui/icons-material/Visibility';
import VisibilityOffIcon from '@mui/icons-material/VisibilityOff';
import { t } from '../i18n.js';

// A password or PIN box with an eye button to show what was typed. Hidden again each time the window opens.
export default function SecretField({ InputProps, ...props }) {
  const [shown, setShown] = useState(false);
  return (
    <TextField
      {...props}
      type={shown ? 'text' : 'password'}
      InputProps={{
        ...InputProps,
        endAdornment: (
          <InputAdornment position="end">
            <IconButton edge="end" size="small" onClick={() => setShown((v) => !v)} onMouseDown={(e) => e.preventDefault()} aria-label={shown ? t("Hide password") : t("Show password")} aria-pressed={shown}>
              {shown ? <VisibilityOffIcon fontSize="small" /> : <VisibilityIcon fontSize="small" />}
            </IconButton>
          </InputAdornment>
        ),
      }}
    />
  );
}
