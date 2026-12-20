import { useState, useRef, useEffect } from 'react';
import {
  RecaptchaVerifier,
  signInWithPhoneNumber,
  signOut,
} from 'firebase/auth';
import { setDoc } from 'firebase/firestore';
import { auth } from '../firebase/config';
import { accountRef, findAccountByPhone } from '../utils/identity';
import { toE164, formatE164 } from '../utils/helpers';
import { getStoredInvite, fetchInvite, inviteStatus } from '../utils/invites';

const RECAPTCHA_ID = 'ftfc-recaptcha-container';

// Why an unknown number can't join, by invite status.
const INVITE_BLOCK = {
  missing: "We don't recognize this number. FTFC is invite-only — ask an admin for an invite link. Already a member with a new number? Message an admin.",
  used: 'This invite link has already been used. Ask an admin for a new one.',
  expired: 'This invite link has expired. Ask an admin for a new one.',
  canceled: 'This invite link was canceled. Ask an admin for a new one.',
};

// Country picker for the phone field. US/Canada first (most players); "Other"
// means type the full number starting with + and the country code.
const COUNTRIES = [
  { code: '1',   label: '🇺🇸 US / Canada +1', placeholder: '646 555 1234' },
  { code: '44',  label: '🇬🇧 UK +44',         placeholder: '07911 123456' },
  { code: '353', label: '🇮🇪 Ireland +353',   placeholder: '085 123 4567' },
  { code: '55',  label: '🇧🇷 Brazil +55',     placeholder: '11 98765 4321' },
  { code: '52',  label: '🇲🇽 Mexico +52',     placeholder: '55 1234 5678' },
  { code: '54',  label: '🇦🇷 Argentina +54',  placeholder: '9 11 1234 5678' },
  { code: '57',  label: '🇨🇴 Colombia +57',   placeholder: '301 234 5678' },
  { code: '33',  label: '🇫🇷 France +33',     placeholder: '06 12 34 56 78' },
  { code: '49',  label: '🇩🇪 Germany +49',    placeholder: '0151 23456789' },
  { code: '34',  label: '🇪🇸 Spain +34',      placeholder: '612 34 56 78' },
  { code: '39',  label: '🇮🇹 Italy +39',      placeholder: '312 345 6789' },
  { code: '351', label: '🇵🇹 Portugal +351',  placeholder: '912 345 678' },
  { code: '',    label: '🌍 Other (type +code)', placeholder: '+81 90 1234 5678' },
];

export default function PhoneVerify({ uid, onClose, onVerified, onboarding = false, updating = false, requireInvite = false }) {
  const [step, setStep] = useState('phone');
  const [phone, setPhone] = useState('');
  const [dialCode, setDialCode] = useState('1');
  const [sentTo, setSentTo] = useState(''); // the E.164 number the code went to
  const [code, setCode] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [invite, setInvite] = useState(null);       // this device's invite, if any
  const confirmRef = useRef(null);
  const recaptchaRef = useRef(null);

  // Onboarding with a stored invite code: load it so we can greet them.
  useEffect(() => {
    if (!requireInvite) return;
    const code = getStoredInvite();
    if (code) fetchInvite(code).then(setInvite).catch(() => {});
  }, [requireInvite]);

  useEffect(() => () => {
    if (recaptchaRef.current) {
      try { recaptchaRef.current.clear(); } catch { /* noop */ }
      recaptchaRef.current = null;
    }
  }, []);

  const resetRecaptcha = () => {
    if (recaptchaRef.current) {
      try { recaptchaRef.current.clear(); } catch { /* noop */ }
      recaptchaRef.current = null;
    }
  };

  const handleSendCode = async (e) => {
    e.preventDefault();
    setError('');
    const e164 = toE164(phone, dialCode);
    if (!e164) {
      setError(dialCode === '1'
        ? 'Enter your 10-digit US number, e.g. 646 555 1234. Not a US number? Pick your country above.'
        : dialCode === ''
          ? 'Type your full number starting with + and the country code, e.g. +81 90 1234 5678.'
          : "That number doesn't look right. Check it and try again.");
      return;
    }

    setBusy(true);
    try {
      // Invite-only: a number we don't know needs a valid invite. Checked BEFORE
      // texting, so uninvited numbers never cost an SMS.
      if (requireInvite) {
        const owner = await findAccountByPhone(e164);
        if (!owner) {
          const inv = await fetchInvite(getStoredInvite());
          const status = inviteStatus(inv);
          if (status !== 'valid') {
            setError(INVITE_BLOCK[status] || INVITE_BLOCK.missing);
            return;
          }
        }
      }
      if (!recaptchaRef.current) {
        recaptchaRef.current = new RecaptchaVerifier(auth, RECAPTCHA_ID, {
          size: 'invisible',
        });
      }
      confirmRef.current = await signInWithPhoneNumber(auth, e164, recaptchaRef.current);
      setSentTo(e164);
      setStep('code');
    } catch (err) {
      console.error('[FTFC] signInWithPhoneNumber failed:', err);
      const msg = err.code === 'auth/invalid-phone-number'
        ? `${formatE164(e164)} isn't a valid number. Check it, or pick a different country.`
        : err.code === 'auth/too-many-requests'
          ? "Too many tries for now — texting is paused for a bit to stop spam. Wait about an hour before trying again (each extra tap restarts the wait). Still stuck? Message an admin."
          : err.code === 'auth/operation-not-allowed'
            ? "We can't text numbers in that country yet. Message an admin and they'll sort it out."
            : err.code === 'auth/quota-exceeded'
              ? "We've hit today's texting limit. Try again tomorrow, or message an admin."
              : `Could not send the code. Try again. [${err.code}]`;
      setError(msg);
      resetRecaptcha();
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmCode = async (e) => {
    e.preventDefault();
    setError('');
    if (!/^\d{6}$/.test(code)) {
      setError('Code is 6 digits.');
      return;
    }
    if (!confirmRef.current) {
      setError('Verification expired. Start over.');
      setStep('phone');
      return;
    }

    setBusy(true);
    try {
      await confirmRef.current.confirm(code);
      const e164 = sentTo;

      // Who (if anyone) already owns this verified number?
      const owner = await findAccountByPhone(e164);
      // We only used Firebase Auth to prove ownership of the number — drop the session.
      try { await signOut(auth); } catch { /* noop */ }

      // No account resolved for this device yet (onboarding, or a legacy device):
      // adopt the number's account if one exists, else hand a brand-new number to
      // name entry.
      if (onboarding || !uid) {
        if (owner) onVerified?.({ adoptedName: owner.name, uid: owner.uid });
        else onVerified?.({ newPhone: e164 });
        onClose?.();
        return;
      }

      // A signed-in account is verifying a number. If it already belongs to a
      // DIFFERENT account, that's who they really are → adopt it (one number, one
      // person — this is what collapses typo'd duplicates).
      if (owner && owner.uid !== uid) {
        onVerified?.({ adoptedName: owner.name, uid: owner.uid });
        onClose?.();
        return;
      }

      // Stamp the verified number on my own account.
      await setDoc(accountRef(uid), {
        phone: e164, phoneVerified: true, phoneVerifiedAt: Date.now(),
      }, { merge: true });
      onVerified?.({ phone: e164 });
      onClose?.();
    } catch (err) {
      console.error('[FTFC] confirm failed:', err);
      const msg = err.code === 'auth/invalid-verification-code'
        ? 'Wrong code. Try again.'
        : err.code === 'auth/code-expired'
          ? 'Code expired. Send a new one.'
          : 'Could not verify the code.';
      setError(msg);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="modal-overlay">
      <div className="modal">
        <div className="modal-icon-wrap">📱</div>
        <h2 className="modal-title">
          {step === 'code' ? 'Enter the code'
            : updating ? 'Update your phone' : 'Verify your phone'}
        </h2>
        <p className="modal-subtitle">
          {step === 'code'
            ? `We texted a 6-digit code to ${formatE164(sentTo)}. Enter it below.`
            : updating
              ? "Got a new number? Enter it and we'll text a code to confirm it. Your name, history and gear stay the same."
              : requireInvite
                ? (inviteStatus(invite) === 'valid'
                  ? `You're invited to FTFC${invite.forName ? `, ${invite.forName}` : ''}! Verify your number to join.`
                  : 'Members: verify your number to sign in. New here? FTFC is invite-only — you need an invite link from an admin.')
                : "New this season: verify your number once so we know every player is real. It takes a few seconds — and you'll only ever do it this one time."}
        </p>

        {step === 'phone' ? (
          <form onSubmit={handleSendCode}>
            <select
              className="form-input"
              aria-label="Country"
              value={dialCode}
              onChange={(e) => { setDialCode(e.target.value); setError(''); }}
              disabled={busy}
              style={{ marginBottom: 8 }}
            >
              {COUNTRIES.map((c) => <option key={c.label} value={c.code}>{c.label}</option>)}
            </select>
            <input
              className="form-input"
              type="tel"
              inputMode="tel"
              autoComplete="tel"
              aria-label="Phone number"
              placeholder={(COUNTRIES.find((c) => c.code === dialCode) || COUNTRIES[0]).placeholder}
              value={phone}
              onChange={(e) => { setPhone(e.target.value); setError(''); }}
              autoFocus
              disabled={busy}
            />
            <p className="modal-note" style={{ textAlign: 'left', margin: '4px 0 0' }}>
              {dialCode === '1'
                ? 'Just your 10-digit number — no need to add +1.'
                : dialCode === ''
                  ? 'Start with + and your country code.'
                  : 'Your number as you\'d dial it locally — we add the country code.'}
            </p>
            {error && <p className="form-error">{error}</p>}
            <button type="submit" className="btn btn-primary btn-full" disabled={busy}>
              {busy ? 'Sending…' : 'Send code'}
            </button>
          </form>
        ) : (
          <form onSubmit={handleConfirmCode}>
            <input
              className="form-input"
              type="tel"
              inputMode="numeric"
              placeholder="123456"
              value={code}
              onChange={(e) => {
                setCode(e.target.value.replace(/\D/g, '').slice(0, 6));
                setError('');
              }}
              autoFocus
              disabled={busy}
            />
            {error && <p className="form-error">{error}</p>}
            <button type="submit" className="btn btn-primary btn-full" disabled={busy}>
              {busy ? 'Verifying…' : 'Verify'}
            </button>
            <button
              type="button"
              className="btn btn-ghost btn-full"
              onClick={() => { setStep('phone'); setCode(''); setError(''); setSentTo(''); resetRecaptcha(); }}
              style={{ marginTop: 8 }}
              disabled={busy}
            >
              Change number
            </button>
          </form>
        )}

        {!onboarding && (
          <button
            type="button"
            className="btn btn-ghost btn-full"
            onClick={onClose}
            style={{ marginTop: -6 }} // .modal's 14px gap − 6 = 8px, like the other buttons
            disabled={busy}
          >
            Cancel
          </button>
        )}

        <div id={RECAPTCHA_ID}></div>

        <p className="modal-note">
          We use your number only to confirm you're a real human. Standard SMS rates may apply.
        </p>
      </div>
    </div>
  );
}
