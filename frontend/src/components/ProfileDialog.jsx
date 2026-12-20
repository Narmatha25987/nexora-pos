import { useState } from 'react';
import { Alert, Box, Button, Dialog, DialogContent, DialogTitle, Divider, Paper, Stack, TextField, Typography } from '@mui/material';
import LockOutlinedIcon from '@mui/icons-material/LockOutlined';
import CheckIcon from '@mui/icons-material/Check';
import SaveIcon from '@mui/icons-material/Save';
import { api } from '../api.js';
import { ACCENTS, SIDEBARS, sidebarLook, useAccent } from '../theme.js';
import { t } from '../i18n.js';

export default function ProfileDialog({ open, user, onClose }) {
  const { accent, setAccent, sidebar, setSidebar } = useAccent();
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

          {/* Theme Settings */}
          <Box>
            <Typography fontWeight={700} sx={{ mb: 1.5 }}>{t("Colour Theme")}</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>{t("Buttons, highlights and table headers use this colour. It is saved for your login on this device.")}</Typography>
            <Stack direction="row" flexWrap="wrap" gap={1.5}>
              {ACCENTS.map((a) => (
                <Button
                  key={a.key}
                  onClick={() => setAccent(a.key)}
                  aria-label={t("{0} theme", [t(a.label)])}
                  aria-pressed={accent === a.key}
                  sx={{
                    flexDirection: 'column',
                    gap: 0.5,
                    p: 1,
                    borderRadius: 2,
                    border: '2px solid',
                    borderColor: accent === a.key ? a.color : 'transparent',
                    width: 84,
                    '&:hover': { borderColor: a.color },
                  }}
                >
                  <Box sx={{ width: 40, height: 40, borderRadius: '50%', bgcolor: a.color, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#fff' }}>
                    {accent === a.key && <CheckIcon />}
                  </Box>
                  <Typography variant="caption" fontWeight={accent === a.key ? 700 : 500}>{t(a.label)}</Typography>
                </Button>
              ))}
            </Stack>

            <Typography fontWeight={700} sx={{ mt: 2.5, mb: 1 }}>{t("Sidebar Colour")}</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 1.5 }}>{t("The menu on the left and the page headings. Dark, gradient or light.")}</Typography>
            {['Dark', 'Gradient', 'Light'].map((group) => (
              <Box key={group} sx={{ mt: 1.5 }}>
                <Typography variant="caption" color="text.secondary" fontWeight={700} sx={{ textTransform: 'uppercase', letterSpacing: 1 }}>
                  {t(group)}
                </Typography>
                <Stack direction="row" flexWrap="wrap" gap={1.5} sx={{ mt: 0.75 }}>
                  {SIDEBARS.filter((x) => x.group === group).map((x) => {
                    const look = sidebarLook(x.key, accent);
                    const chosen = sidebar === x.key;
                    return (
                      <Button
                        key={x.key}
                        onClick={() => setSidebar(x.key)}
                        aria-label={t("{0} sidebar", [t(x.label)])}
                        aria-pressed={chosen}
                        sx={{ flexDirection: 'column', gap: 0.5, p: 0.75, borderRadius: 2, border: '2px solid', borderColor: chosen ? 'primary.main' : 'transparent', width: 84 }}
                      >
                        <Box sx={{ width: 64, height: 44, borderRadius: 1.5, background: look.css, border: '1px solid #D5D9E0', color: look.dark ? '#fff' : '#1F2A3C', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                          {chosen ? <CheckIcon /> : <Box sx={{ width: 30, height: 4, borderRadius: 2, bgcolor: 'currentColor', opacity: 0.45 }} />}
                        </Box>
                        <Typography variant="caption" fontWeight={chosen ? 700 : 500}>{t(x.label)}</Typography>
                      </Button>
                    );
                  })}
                </Stack>
              </Box>
            ))}
          </Box>

          <Button variant="outlined" onClick={onClose} fullWidth>
            {t("Close")}
          </Button>
        </Stack>
      </DialogContent>
    </Dialog>
  );
}
