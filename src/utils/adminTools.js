// Small helpers used by the admin and treasurer dashboards.
import axios from 'axios';
import { notify } from './notify.js';

// Set a new password for a student. The old password cannot be read (it is stored as a hash), only replaced.
export async function resetStudentPassword(email) {
  if (!email) return;
  const typed = window.prompt(
    `Reset the password for ${email}.\n\nLeave this empty to make a temporary password, or type the new password yourself (at least 6 characters).`,
    ''
  );
  if (typed === null) return;
  const sendMail = window.confirm('Also email the new password to the student?');
  try {
    const res = await axios.post('/stepcone/stepcone_backend/sc_reset_password.php', { email, password: typed.trim(), notify: sendMail });
    if (res.data?.status === 'success') {
      window.prompt(`Done. The new password for ${email} is below (copy it now, it cannot be shown again).${res.data.emailed ? ' It was also emailed to the student.' : ''}`, res.data.password);
    } else {
      notify(res.data?.message || 'Could not reset the password.', 'error');
    }
  } catch (err) {
    notify(err?.response?.data?.message || 'Could not reset the password.', 'error');
  }
}
