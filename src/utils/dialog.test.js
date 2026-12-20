import { describe, it, expect } from 'vitest';
import { ask, tell, askText, currentDialog, settle, subscribe } from './dialog.js';

describe('dialogs', () => {
  it('answers each kind of dialog with what the call site expects', async () => {
    const yes = ask({ headline: 'Sure?', confirmLabel: 'Yes' });
    settle(currentDialog().id, true);
    expect(await yes).toBe(true);

    const no = ask({ headline: 'Sure?', confirmLabel: 'Yes' });
    settle(currentDialog().id, false);
    expect(await no).toBe(false);

    const typed = askText({ headline: 'Reassign', confirmLabel: 'Reassign' });
    settle(currentDialog().id, '555 123 4567');
    expect(await typed).toBe('555 123 4567');

    const cancelled = askText({ headline: 'Reassign', confirmLabel: 'Reassign' });
    settle(currentDialog().id, null);
    expect(await cancelled).toBe(null);

    expect(currentDialog()).toBe(null);
  });

  it('shows one at a time, in the order they were opened', async () => {
    const first = tell({ body: 'one' });
    const second = tell({ body: 'two' });
    expect(currentDialog().body).toBe('one');
    settle(currentDialog().id);
    await first;
    expect(currentDialog().body).toBe('two');
    settle(currentDialog().id);
    await second;
    expect(currentDialog()).toBe(null);
  });

  it('tells the host whenever the dialog on screen changes', async () => {
    let calls = 0;
    const stop = subscribe(() => { calls += 1; });
    const done = tell({ body: 'hi' });
    settle(currentDialog().id);
    await done;
    stop();
    expect(calls).toBe(2); // opened, closed
  });

  it('ignores a second answer to the same dialog', async () => {
    const p = ask({ headline: 'Sure?', confirmLabel: 'Yes' });
    const { id } = currentDialog();
    settle(id, true);
    settle(id, false);
    expect(await p).toBe(true);
  });
});
