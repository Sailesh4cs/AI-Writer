import type { AIAction, ToneOption, ActionSelectedEvent } from '../types';
import { FLOATING_MENU_STYLES } from './styles';
import { log } from '../config';

// ─────────────────────────────────────────────────────────────────────────────
// Floating Action Menu
//
// Appears near a text selection. Rendered inside Shadow DOM to avoid any
// CSS collisions with Contentful's own styles.
// ─────────────────────────────────────────────────────────────────────────────

export type MenuEventHandler = (event: ActionSelectedEvent) => void;

interface MenuAction {
  id: AIAction;
  label: string;
  icon: string;
}

const MENU_ACTIONS: MenuAction[] = [
  { id: 'improve_writing', label: 'Improve Writing', icon: '✨' },
  { id: 'make_shorter',    label: 'Make Shorter',    icon: '↙' },
  { id: 'make_longer',     label: 'Make Longer',     icon: '↗' },
  { id: 'fix_grammar',     label: 'Fix Grammar',     icon: '✓' },
  { id: 'change_tone',     label: 'Change Tone',     icon: '🎨' },
];

const TONE_OPTIONS: { id: ToneOption; label: string }[] = [
  { id: 'professional', label: 'Professional' },
  { id: 'friendly',     label: 'Friendly' },
  { id: 'concise',      label: 'Concise' },
  { id: 'confident',    label: 'Confident' },
];

export const FLOATING_MENU_HOST_ID = 'ai-writer-menu-host';

export class FloatingMenu {
  private host: HTMLDivElement;
  private shadow: ShadowRoot;
  private menuEl: HTMLDivElement | null = null;
  private toneOpen = false;
  private onAction: MenuEventHandler;

  constructor(onAction: MenuEventHandler) {
    this.onAction = onAction;

    this.host = document.createElement('div');
    this.host.id = FLOATING_MENU_HOST_ID;
    // Host sits outside normal document flow
    this.host.style.cssText = 'position:fixed;top:0;left:0;z-index:2147483647;pointer-events:none;';
    this.shadow = this.host.attachShadow({ mode: 'open' });

    const style = document.createElement('style');
    style.textContent = FLOATING_MENU_STYLES;
    this.shadow.appendChild(style);

    document.body.appendChild(this.host);
    log('FloatingMenu: shadow host attached');
  }

  /** Show the menu positioned above/near the selection bounding rect */
  show(selectionRect: DOMRect): void {
    this.toneOpen = false;
    this.renderMenu();
    this.positionMenu(selectionRect);
    this.host.style.pointerEvents = 'auto';
    log('FloatingMenu: shown');
  }

  hide(): void {
    this.menuEl?.remove();
    this.menuEl = null;
    this.host.style.pointerEvents = 'none';
    log('FloatingMenu: hidden');
  }

  destroy(): void {
    this.hide();
    this.host.remove();
  }

  isVisible(): boolean {
    return this.menuEl !== null;
  }

  private positionMenu(rect: DOMRect): void {
    if (!this.menuEl) return;

    const menuH = this.menuEl.offsetHeight || 220;
    const menuW = this.menuEl.offsetWidth  || 200;
    const margin = 10;

    // Default: above the selection
    let top  = rect.top  - menuH - 8;
    let left = rect.left;

    // If not enough space above, place below
    if (top < margin) top = rect.bottom + 8;

    // Clamp horizontally
    if (left + menuW > window.innerWidth - margin) {
      left = window.innerWidth - menuW - margin;
    }
    if (left < margin) left = margin;

    this.menuEl.style.top  = `${top}px`;
    this.menuEl.style.left = `${left}px`;
  }

  private renderMenu(): void {
    this.menuEl?.remove();

    const menu = document.createElement('div');
    menu.className = 'ai-menu';

    // ── Header ───────────────────────────────────────────────────────────────
    const header = document.createElement('div');
    header.className = 'ai-menu-header';
    header.innerHTML = `
      <div class="ai-menu-logo">AI</div>
      <span class="ai-menu-title">AI Writer</span>
    `;
    menu.appendChild(header);

    // ── Action Buttons ────────────────────────────────────────────────────────
    for (const action of MENU_ACTIONS) {
      if (action.id === 'change_tone') {
        menu.appendChild(this.buildToneSection());
      } else {
        menu.appendChild(this.buildActionBtn(action));
      }
    }

    this.menuEl = menu;
    this.shadow.appendChild(menu);
  }

  private buildActionBtn(action: MenuAction): HTMLButtonElement {
    const btn = document.createElement('button');
    btn.className = 'ai-menu-btn';
    btn.innerHTML = `
      <span class="btn-icon">${action.icon}</span>
      <span class="btn-label">${action.label}</span>
    `;
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.onAction({ action: action.id });
      this.hide();
    });
    return btn;
  }

  private buildToneSection(): HTMLDivElement {
    const wrapper = document.createElement('div');

    // Main "Change Tone" toggle button
    const chevron = document.createElement('em');
    chevron.className = 'chevron';
    chevron.textContent = '▾';

    const toggleBtn = document.createElement('button');
    toggleBtn.className = 'ai-menu-btn';
    toggleBtn.innerHTML = `
      <span class="btn-icon">🎨</span>
      <span class="btn-label">Change Tone</span>
    `;
    toggleBtn.appendChild(chevron);

    // Tone sub-menu
    const submenu = document.createElement('div');
    submenu.className = 'tone-submenu';

    for (const tone of TONE_OPTIONS) {
      const toneBtn = document.createElement('button');
      toneBtn.className = 'tone-btn';
      toneBtn.innerHTML = `<span class="tone-dot"></span>${tone.label}`;
      toneBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this.onAction({ action: 'change_tone', tone: tone.id });
        this.hide();
      });
      submenu.appendChild(toneBtn);
    }

    toggleBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      this.toneOpen = !this.toneOpen;
      submenu.classList.toggle('visible', this.toneOpen);
      chevron.classList.toggle('open', this.toneOpen);
      // Re-position after submenu expands
      const rect = this.host.getBoundingClientRect();
      if (this.menuEl) this.positionMenu(rect);
    });

    wrapper.appendChild(toggleBtn);
    wrapper.appendChild(submenu);
    return wrapper;
  }
}
