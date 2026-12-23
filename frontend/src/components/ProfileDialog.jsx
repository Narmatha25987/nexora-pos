import { useState } from 'react';
import { Alert, Box, Button, Dialog, DialogContent, DialogTitle, Divider, Paper, Stack, TextField, Typography } from '@mui/material';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import CheckIcon from '@mui/icons-material/Check';
import SaveIcon from '@mui/icons-material/Save';
import { api } from '../api.js';
import ThemeSettings from './ThemeSettings.jsx';
import { t } from '../i18n.js';

export default function ProfileDialog({ open, user, onClose }) {
  const [oldPassword, setOldPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [success, setSucess] = useState('');
  const [loading, setLoading] = useState(false);

  const changePassword = async (e) => {
    e.preventDefault();
    if (!oldPassword || !newPassword) {
      setError(t("Please enter both passwords"));
      return;
    }
    if (newPassword !== confirmPassword) {
      setError(t("New passwords do not match"));
      return;
    }
    if (newPassword.length < 6) {
      setError(t("Password must be at least 6 characters"));
      return;
    }

    setLoading(true);
    try {
      await api('/api/profile/password', {
        method: 'POST',
        body: JSON.stringify({ oldPassword, newPassword }),
      });
      setSucess(t("Password changed successfully"));
      setOldPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setError('');
      setTimeout(() => setSucess(''), 3000);
    } catch (err) {
      setError(err.message);
      setSucess('');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth slotProps={{ paper: { sx: { borderRadius: 4 } } }}>
      <DialogTitle sx={{ pb: 1 }}>{t("My Profile")}</DialogTitle>
      <DialogContent sx={{ pt: 2 }}>
        <Stack spacing={2.5}>
          {/* User Info - Read Only */}
          <Paper sx={{ p: 2, bgcolor: 'action.hover' }}>
            <Typography fontWeight={700} sx={{ mb: 1.5 }}>{t("Account Information")}</Typography>
            <Box sx={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 1.5 }}>
              <Box>
                <Typography variant="caption" color="text.secondary">{t("Full Name")}</Typography>
                <Typography fontWeight={600}>{user.name}</Typography>
              </Box>
              <Box>
                <Typography variant="caption" color="text.secondary">{t("Username")}</Typography>
                <Typography fontWeight={600}>{user.username}</Typography>
              </Box>
              <Box>
                <Typography variant="caption" color="text.secondary">{t("Role")}</Typography>
                <Typography fontWeight={600}>{user.role}</Typography>
              </Box>
            </Box>
          </Paper>

          <Divider />

          {/* Change Password */}
          <Box>
            <Typography fontWeight={700} sx={{ mb: 1.5, display: 'flex', alignItems: 'center', gap: 1 }}>
              <LockOutlinedIcon fontSize="small" />
              {t("Change Password")}
            </Typography>
            <Stack spacing={1.5} component="form" onSubmit={changePassword}>
              <TextField
                label={t("Current Password")}
                type="password"
                value={oldPassword}
                onChange={(e) => setOldPassword(e.target.value)}
                fullWidth
                size="small"
                disabled={loading}
              />
              <TextField
                label={t("New Password")}
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                fullWidth
                size="small"
                disabled={loading}
              />
              <TextField
                label={t("Confirm Password")}
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                fullWidth
                size="small"
                disabled={loading}
              />
              {error && <Alert severity="error">{error}</Alert>}
              {success && <Alert severity="success" icon={<CheckIcon />}>{success}</Alert>}
              <Button type="submit" variant="contained" startIcon={<SaveIcon />} fullWidth disabled={loading}>
                {t("Change Password")}
              </Button>
            </Stack>
          </Box>

          <Divider />

          <ThemeSettings />

          <Button variant="outlined" onClick={onClose} fullWidth>
            {t("Close")}
          </Button>
        </Stack>
      </DialogContent>
    </Dialog>
  );
}
