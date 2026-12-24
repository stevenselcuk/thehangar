import { RefObject, useEffect } from 'react';
import { useReveal } from '../components/reveal/RevealContext.ts';

/**
 * Keyboard shortcuts for the action panel.
 *
 * - 1–9 press the first nine visible, enabled ActionButtons in the panel,
 *   in on-screen (DOM) order.
 * - R repeats the last action pressed, by key or by mouse.
 *
 * It works off the DOM rather than React props so that every ActionButton in
 * the panel — including the ones the per-location tabs render — takes part
 * without each tab having to pass an index down. ActionButton marks its
 * <button> with `data-hotkey-target` (an identity string) and
 * `data-hotkey-disabled` (its `disabled` prop, level locks included); this
 * hook writes `data-hotkey="n"` / `data-hotkey-repeat` back onto the buttons
 * it assigns, and ActionButton's CSS draws the badges from those.
 *
 * Numbering skips buttons that are disabled outright but keeps ones that are
 * only busy (mid-cooldown or spam-locked: the native `disabled` attribute
 * without `data-hotkey-disabled`), so the numbers do not shuffle every time
 * an action is running. Pressing a busy button's number does nothing.
 *
 * Keys are ignored while typing in a field, with a modifier held, or while a
 * modal overlay is open.
 */

export const REPEAT_KEY = 'r';
const MAX_HOTKEYS = 9;
const TARGET_SELECTOR = 'button[data-hotkey-target]';

export interface ActionHotkeyOptions {
  enabled?: boolean;
  /** Override for tests (jsdom has no layout). */
  isVisible?: (el: HTMLElement) => boolean;
  /** Override for tests / callers with their own modal state. */
  isModalOpen?: () => boolean;
}

const defaultIsVisible = (el: HTMLElement): boolean => el.getClientRects().length > 0;

/**
 * Whether a blocking overlay is up. Modals in this codebase are mostly
 * `fixed inset-0` backdrops; the always-mounted ones (the blackout curtain,
 * the cursor effect) are `pointer-events-none` while inactive.
 */
export const defaultIsModalOpen = (): boolean => {
  if (document.querySelector('[aria-modal="true"]')) return true;
  const overlays = document.querySelectorAll<HTMLElement>('.fixed.inset-0');
  for (const el of overlays) {
    if (!el.classList.contains('pointer-events-none')) return true;
  }
  return false;
};

const isTypingTarget = (target: EventTarget | null): boolean => {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
};

const isEligible = (btn: HTMLButtonElement, isVisible: (el: HTMLElement) => boolean) =>
  btn.dataset.hotkeyDisabled !== 'true' && isVisible(btn);

/** The buttons that get 1–9, in order. Exported for tests. */
export const pickHotkeyTargets = (
  container: ParentNode,
  isVisible: (el: HTMLElement) => boolean = defaultIsVisible
): HTMLButtonElement[] =>
  Array.from(container.querySelectorAll<HTMLButtonElement>(TARGET_SELECTOR))
    .filter((b) => isEligible(b, isVisible))
    .slice(0, MAX_HOTKEYS);

export const useActionHotkeys = (
  containerRef: RefObject<HTMLElement | null>,
  {
    enabled: enabledOpt = true,
    isVisible = defaultIsVisible,
    isModalOpen = defaultIsModalOpen,
  }: ActionHotkeyOptions = {}
): void => {
  // Number keys are something the player learns, a while in.
  const learned = useReveal().has('ui.hotkeys');
  const enabled = enabledOpt && learned;
  useEffect(() => {
    const container = containerRef.current;
    if (!enabled || !container) return;

    let lastButton: HTMLButtonElement | null = null;
    let lastId: string | null = null;
    let frame = 0;

    const assign = () => {
      frame = 0;
      const targets = new Set(pickHotkeyTargets(container, isVisible));
      let n = 0;
      container.querySelectorAll<HTMLButtonElement>(TARGET_SELECTOR).forEach((btn) => {
        if (targets.has(btn)) {
          n += 1;
          const key = String(n);
          if (btn.dataset.hotkey !== key) btn.dataset.hotkey = key;
          btn.setAttribute('aria-keyshortcuts', btn === lastButton ? `${key} R` : key);
        } else {
          if (btn.dataset.hotkey !== undefined) delete btn.dataset.hotkey;
          if (btn !== lastButton) btn.removeAttribute('aria-keyshortcuts');
        }
        const isLast = btn === lastButton;
        if (isLast && btn.dataset.hotkeyRepeat === undefined) btn.dataset.hotkeyRepeat = 'R';
        if (!isLast && btn.dataset.hotkeyRepeat !== undefined) delete btn.dataset.hotkeyRepeat;
      });
    };

    const schedule = () => {
      if (frame) return;
      frame =
        typeof requestAnimationFrame === 'function'
          ? requestAnimationFrame(assign)
          : (setTimeout(assign, 0) as unknown as number);
    };

    const remember = (btn: HTMLButtonElement) => {
      lastButton = btn;
      lastId = btn.dataset.hotkeyTarget ?? null;
      assign();
    };

    const findLast = (): HTMLButtonElement | null => {
      if (lastButton && lastButton.isConnected && container.contains(lastButton)) return lastButton;
      if (!lastId) return null;
      const match = Array.from(container.querySelectorAll<HTMLButtonElement>(TARGET_SELECTOR)).find(
        (b) => b.dataset.hotkeyTarget === lastId && isEligible(b, isVisible)
      );
      if (match) lastButton = match;
      return match ?? null;
    };

    const onClickCapture = (e: MouseEvent) => {
      const btn = (e.target as HTMLElement | null)?.closest?.(TARGET_SELECTOR);
      if (btn instanceof HTMLButtonElement && container.contains(btn) && !btn.disabled) {
        remember(btn);
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.repeat) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (isTypingTarget(e.target)) return;
      if (isModalOpen()) return;

      const key = e.key.toLowerCase();
      let btn: HTMLButtonElement | null = null;
      if (key.length === 1 && key >= '1' && key <= '9') {
        btn = pickHotkeyTargets(container, isVisible)[Number(key) - 1] ?? null;
      } else if (key === REPEAT_KEY && !e.shiftKey) {
        btn = findLast();
      } else {
        return;
      }
      if (!btn) return;
      e.preventDefault();
      if (btn.disabled) return; // busy: cooldown or spam lock
      btn.click(); // the capture listener records it as the last action
    };

    const observer = new MutationObserver(schedule);
    observer.observe(container, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: [
        'disabled',
        'data-hotkey-disabled',
        'data-hotkey-target',
        'class',
        'style',
        'hidden',
      ],
    });

    container.addEventListener('click', onClickCapture, true);
    window.addEventListener('keydown', onKeyDown);
    assign();

    return () => {
      observer.disconnect();
      container.removeEventListener('click', onClickCapture, true);
      window.removeEventListener('keydown', onKeyDown);
      if (frame) {
        if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(frame);
        clearTimeout(frame);
      }
      container.querySelectorAll<HTMLButtonElement>(TARGET_SELECTOR).forEach((btn) => {
        delete btn.dataset.hotkey;
        delete btn.dataset.hotkeyRepeat;
        btn.removeAttribute('aria-keyshortcuts');
      });
    };
  }, [containerRef, enabled, isVisible, isModalOpen]);
};
