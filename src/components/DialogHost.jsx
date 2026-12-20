// Draws the dialog opened by ask(), tell(), askText() or showText()
// (src/utils/dialog.js). Mounted once, in main.jsx.
//
// Figma 3155:9399: a black 20% scrim over the app; a Cream card 20px from each
// side and 40px from the bottom; an optional warning icon and headline over the
// body copy; Cancel and the confirm button side by side, or a single button.
//
// Escape or a tap on the scrim answers "Cancel" (or closes a one-button dialog).
// The page behind can't be scrolled or tabbed into while a dialog is open.

import { useEffect, useId, useRef, useState, useSyncExternalStore } from 'react';
import { currentDialog, settle, subscribe } from '../utils/dialog';
import warningIcon from '../assets/icons/warning.svg';
import './Dialog.css';

const ICONS = { warning: warningIcon };

export default function DialogHost() {
  const dialog = useSyncExternalStore(subscribe, currentDialog);
  // Keyed by id, so each dialog starts with an empty field and fresh focus.
  return dialog ? <Dialog key={dialog.id} dialog={dialog} /> : null;
}

function Dialog({ dialog }) {
  const {
    kind, id, icon, headline, body, placeholder, value,
    confirmLabel, cancelLabel = 'Cancel', danger = false,
    buttonLabel = kind === 'showText' ? 'Done' : 'Got it',
  } = dialog;
  const twoButtons = kind === 'ask' || kind === 'askText';
  const [text, setText] = useState('');
  const headlineId = useId();
  const bodyId = useId();
  const cardRef = useRef(null);
  const firstFocusRef = useRef(null);
  const keyboardGap = useKeyboardGap();

  const answer = (v) => settle(id, v);
  const cancel = () => answer(kind === 'ask' ? false : kind === 'askText' ? null : undefined);
  const accept = () => {
    if (kind === 'ask') answer(true);
    else if (kind === 'askText') { if (text.trim()) answer(text); }
    else answer(undefined);
  };

  // Focus the field; on an "are you sure?" question, Cancel, so a stray Enter
  // backs out instead of confirming; otherwise the only button. Focus goes
  // back where it was when it closes. preventScroll: focusing must never
  // scroll or nudge anything.
  useEffect(() => {
    const before = document.activeElement;
    const el = firstFocusRef.current;
    el?.focus({ preventScroll: true });
    if (kind === 'showText') el?.select();
    return () => { if (before?.isConnected) before.focus({ preventScroll: true }); };
  }, [kind]);

  // Freeze the page behind it. Where the browser shows a permanent scrollbar
  // (a Mac with a mouse, Windows), hiding it would widen the page and shift it
  // sideways, so its width is kept as padding instead.
  useEffect(() => {
    const { body, documentElement } = document;
    const prev = { overflow: body.style.overflow, paddingRight: body.style.paddingRight };
    const scrollbar = window.innerWidth - documentElement.clientWidth;
    body.style.overflow = 'hidden';
    if (scrollbar > 0) body.style.paddingRight = `${scrollbar}px`;
    return () => { body.style.overflow = prev.overflow; body.style.paddingRight = prev.paddingRight; };
  }, []);

  const onKeyDown = (e) => {
    if (e.key === 'Escape') { e.preventDefault(); cancel(); return; }
    if (e.key !== 'Tab') return;
    // Keep Tab inside the card.
    const items = [...cardRef.current.querySelectorAll('button:not(:disabled), input')];
    if (!items.length) return;
    const first = items[0], last = items[items.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  };

  const field = kind === 'askText' || kind === 'showText';

  return (
    <div
      className="dialog-scrim"
      onClick={cancel}
      onKeyDown={onKeyDown}
      style={keyboardGap ? { paddingBottom: 40 + keyboardGap } : undefined}
    >
      <div
        ref={cardRef}
        className="dialog-card"
        role={kind === 'tell' ? 'alertdialog' : 'dialog'}
        aria-modal="true"
        aria-labelledby={headline ? headlineId : undefined}
        aria-label={headline ? undefined : 'Message'}
        aria-describedby={body ? bodyId : undefined}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="dialog-content">
          {icon && <img className="dialog-icon" src={ICONS[icon] || icon} alt="" width="48" height="48" />}
          {headline && <h2 id={headlineId} className="dialog-headline">{headline}</h2>}
          {body && <p id={bodyId} className="dialog-body">{body}</p>}
          {field && (
            // Wrapped, so anything a browser extension adds beside the field (a
            // password manager's button) stays with it instead of adding a gap.
            <div className="dialog-field">
              <input
                ref={firstFocusRef}
                className="form-input"
                type="text"
                aria-label={headline}
                placeholder={placeholder}
                value={kind === 'showText' ? value : text}
                readOnly={kind === 'showText'}
                onChange={(e) => setText(e.target.value)}
                onFocus={kind === 'showText' ? (e) => e.target.select() : undefined}
                onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); accept(); } }}
                autoComplete="off"
                autoCapitalize="words"
                spellCheck={false}
                // Not a sign-in field: ask password managers to leave it alone.
                data-1p-ignore=""
                data-lpignore="true"
                data-bwignore="true"
                data-form-type="other"
              />
            </div>
          )}
        </div>

        {twoButtons ? (
          <div className="dialog-buttons">
            <button
              ref={kind === 'ask' ? firstFocusRef : undefined}
              type="button"
              className="btn btn-ghost"
              onClick={cancel}
            >
              {cancelLabel}
            </button>
            <button
              type="button"
              className={danger ? 'btn btn-danger' : 'btn btn-primary'}
              onClick={accept}
              disabled={kind === 'askText' && !text.trim()}
            >
              {confirmLabel}
            </button>
          </div>
        ) : (
          <div className="dialog-buttons">
            <button
              ref={field ? undefined : firstFocusRef}
              type="button"
              className="btn btn-primary"
              onClick={accept}
            >
              {buttonLabel}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

// How much of the bottom of the screen the phone's keyboard covers, so a dialog
// with a text field can sit above it instead of behind it. Anything under 100px
// isn't a keyboard (a toolbar, zoom), so it's ignored rather than nudging the card.
function useKeyboardGap() {
  const [gap, setGap] = useState(0);
  useEffect(() => {
    const vv = window.visualViewport;
    if (!vv) return undefined;
    const update = () => {
      const covered = Math.round(window.innerHeight - vv.height - vv.offsetTop);
      setGap(covered >= 100 ? covered : 0);
    };
    vv.addEventListener('resize', update);
    vv.addEventListener('scroll', update);
    return () => {
      vv.removeEventListener('resize', update);
      vv.removeEventListener('scroll', update);
    };
  }, []);
  return gap;
}
