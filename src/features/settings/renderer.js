import { getPath, setPath } from '../../core/schema.js';
import { t } from '../../i18n/index.js';
import { showToast } from '../../ui/toast.js';
import { el } from '../../utils/dom.js';
import { fmt } from '../../utils/format.js';
import { normalizeHandle, formatHandleDisplay } from '../../utils/handle.js';
import { normalizeLangCode } from '../../utils/lists.js';
import { findId } from './search.js';
import {
  createButton,
  createButtonRow,
  createColorInput,
  createHint,
  createHotkeyInput,
  createListEditor,
  createNumber,
  createRow,
  createSection,
  createSelect,
  createSlider,
  createSubheading,
  createSwitch,
  createTextInput,
  fillSelect,
} from './controls.js';

/**
 * Turns a declarative tab spec into DOM bound to the settings draft.
 *
 * Tab spec:
 *   { id, titleKey, badge?(rootDraft) → string, sections: SectionSpec[] }
 *   or, for fully custom tabs: { id, titleKey, badge?, render(ctx) → Node }
 *
 * Section spec:
 *   { titleKey?, descKey?, showIf?, controls: ControlSpec[] }
 *
 * Control spec (`path` is relative to the owning feature's settings):
 *   { type: 'switch',  path, labelKey, hintKey? }
 *   { type: 'select',  path, labelKey, hintKey?, options | () => options, onChange? }
 *   { type: 'number',  path, labelKey, hintKey?, min?, max?, step? }
 *   { type: 'slider',  path, labelKey, hintKey?, min, max, step?, presets?: [{ value, labelKey }], zeroKey?, unit? ('px' by default) }
 *   { type: 'text' | 'password' | 'url', path, labelKey, hintKey?, placeholder? }
 *   { type: 'color',   path, labelKey, hintKey?, presets?: [{ value, labelKey }] }
 *   { type: 'hotkey',  path, labelKey, hintKey?, reserved?: string[] }   (stores a KeyboardEvent.code, '' = none)
 *   { type: 'list',    path, kind: 'handle' | 'lang', titleKey, hintKey?, ... }
 *   { type: 'hint',    textKey }
 *   { type: 'subheading', textKey }   (small title that splits a section)
 *   { type: 'button',  labelKey, variant?, onClick(ctx) }
 *   { type: 'group',   controls: ControlSpec[] }
 *   { type: 'custom',  render(ctx) → Node }
 * Every control (and section) accepts `showIf(section, root) → boolean`; a
 * control also accepts `disabledIf(section, root) → boolean` (greyed out).
 * A control may carry `peek: { enter(section, value) → number | void, leave?() }`:
 * hovering / focusing it runs `enter` to highlight its effect on the page
 * (returning 0 shows "nothing to show here" in the panel).
 * Select options: [{ value, labelKey } | { value, label }].
 *
 * Context handed to custom renderers / callbacks:
 *   { root, section, featureId, changed(), subscribe(fn), rerender() }
 */

const label = (key) => (key ? t(key) : '');

/* Page preview: a control with `peek` outlines what it affects on the page
 * (the panel itself stays put — it is docked, not a modal). When nothing on
 * the page can be shown, a note says so above the panel's footer. */
let activePeek = null;

function setPeekState(node, missing) {
  const panel = node.closest('.xp-settings');
  if (!panel) return;
  let note = panel.querySelector('.xp-peek-note');
  if (missing) {
    if (!note) {
      note = el('div', 'xp-peek-note', t('peek.missing'));
      note.setAttribute('role', 'status');
      panel.appendChild(note);
    }
  } else {
    note?.remove();
  }
}

/** Stop the running preview and restore the page (also on close). */
export function endPeek() {
  const current = activePeek;
  activePeek = null;
  current?.spec.peek.leave?.();
  document.querySelectorAll('.xp-peek-note').forEach((note) => note.remove());
}

function resolveOptions(spec) {
  const options = typeof spec.options === 'function' ? spec.options() : spec.options;
  return options.map((option) => ({
    value: option.value,
    label: option.label ?? t(option.labelKey),
  }));
}

/** @returns {{ root: HTMLElement, refresh: () => void }} */
export function renderTab(tab, { draft, featureId, onChange, rerender }) {
  const rootEl = el('div', 'xp-tab');
  /** @type {Array<() => void>} */
  const subscribers = [];
  const visibility = [];
  const locks = [];

  const ctx = {
    root: draft,
    section: draft[featureId] ?? {},
    featureId,
    changed() {
      refresh();
      onChange?.();
    },
    subscribe(fn) {
      subscribers.push(fn);
    },
    rerender,
  };

  function refresh() {
    for (const { node, showIf } of visibility) {
      node.hidden = !showIf(ctx.section, ctx.root);
    }
    for (const { node, disabledIf } of locks) {
      const locked = Boolean(disabledIf(ctx.section, ctx.root));
      node.classList.toggle('is-locked', locked);
      node.querySelectorAll('input, select, button, textarea').forEach((input) => {
        input.disabled = locked;
      });
    }
    for (const fn of subscribers) fn();
  }

  const get = (spec) => getPath(ctx.section, spec.path);
  const set = (spec, value) => {
    setPath(ctx.section, spec.path, value);
    ctx.changed();
    if (activePeek?.spec === spec) activePeek.restart();
  };

  function build(spec) {
    switch (spec.type) {
      case 'switch':
        return createSwitch({
          label: label(spec.labelKey),
          hint: label(spec.hintKey),
          checked: get(spec),
          onChange: (value) => set(spec, value),
        }).row;
      case 'select': {
        const control = createSelect({
          label: label(spec.labelKey),
          hint: label(spec.hintKey),
          options: resolveOptions(spec),
          value: get(spec),
          onChange: (value) => {
            setPath(ctx.section, spec.path, value);
            spec.onChange?.(value, ctx);
            ctx.changed();
          },
        });
        return control.row;
      }
      case 'number':
        return createNumber({
          label: label(spec.labelKey),
          hint: label(spec.hintKey),
          value: get(spec),
          min: spec.min,
          max: spec.max,
          step: spec.step,
          onChange: (value) => set(spec, value),
        }).row;
      case 'slider':
        return createSlider({
          label: label(spec.labelKey),
          hint: label(spec.hintKey),
          value: get(spec),
          min: spec.min,
          max: spec.max,
          step: spec.step,
          presets: (spec.presets ?? []).map((p) => ({ value: p.value, label: t(p.labelKey) })),
          format: (v) => (v === 0 && spec.zeroKey ? t(spec.zeroKey) : `${v} ${spec.unit ?? 'px'}`),
          onChange: (value) => set(spec, value),
        }).row;
      case 'hotkey':
        return createHotkeyInput({
          label: label(spec.labelKey),
          hint: label(spec.hintKey),
          value: get(spec),
          reserved: spec.reserved,
          onChange: (value) => set(spec, value),
        }).row;
      case 'text':
      case 'password':
      case 'url':
        return createTextInput({
          label: label(spec.labelKey),
          hint: label(spec.hintKey),
          type: spec.type,
          value: get(spec),
          placeholder: spec.placeholder,
          onChange: (value) => set(spec, value),
        }).row;
      case 'color':
        return createColorInput({
          label: label(spec.labelKey),
          hint: label(spec.hintKey),
          value: get(spec),
          presets: (spec.presets ?? []).map((preset) => ({
            value: preset.value,
            label: preset.label ?? t(preset.labelKey),
          })),
          onChange: (value) => set(spec, value),
        }).row;
      case 'list':
        return buildList(spec);
      case 'hint':
        return createHint(label(spec.textKey));
      case 'subheading':
        return createSubheading(label(spec.textKey));
      case 'button':
        return createButtonRow(
          createButton({
            label: label(spec.labelKey),
            variant: spec.variant,
            onClick: () => spec.onClick(ctx),
          }),
        );
      case 'group': {
        const group = createRow('xp-group');
        for (const child of spec.controls) appendControl(group, child);
        return group;
      }
      case 'custom':
        return spec.render(ctx);
      default:
        return null;
    }
  }

  function buildList(spec) {
    const isHandle = spec.kind === 'handle';
    const normalize = isHandle ? normalizeHandle : normalizeLangCode;
    const format = isHandle ? formatHandleDisplay : spec.formatItem;
    const editor = createListEditor({
      title: label(spec.titleKey),
      hint: label(spec.hintKey),
      items: get(spec) ?? [],
      formatItem: format,
      addLabel: label(spec.addKey || 'list.add'),
      removeLabel: label('list.remove'),
      emptyText: label(spec.emptyKey || 'list.empty'),
      createInput: () => {
        if (isHandle) {
          const input = document.createElement('input');
          input.type = 'text';
          input.autocomplete = 'off';
          input.spellcheck = false;
          input.placeholder = label(spec.placeholderKey || 'list.handlePlaceholder');
          return input;
        }
        const select = document.createElement('select');
        fillSelect(select, spec.pickerOptions(get(spec) ?? []), '');
        return select;
      },
      readInput: (input) => input.value,
      afterChange: (input, items) => {
        if (!isHandle) fillSelect(input, spec.pickerOptions(items), '');
      },
      validate: (raw, items) => {
        const value = normalize(raw);
        if (!value) return { ok: false, message: label('list.invalid') };
        if (items.includes(value)) {
          return {
            ok: false,
            message: fmt(label('list.exists'), { item: format(value) }),
          };
        }
        return { ok: true, value };
      },
      onReject: (message) => showToast(message, { type: 'warning', force: true }),
      onChange: (items) => set(spec, items),
    });
    return editor.row;
  }

  function appendControl(parent, spec) {
    const node = build(spec);
    if (!node) return;
    node.dataset.xpFind = findId(spec);
    if (spec.peek) attachPeek(node, spec);
    if (spec.showIf) visibility.push({ node, showIf: spec.showIf });
    if (spec.disabledIf) locks.push({ node, disabledIf: spec.disabledIf });
    parent.appendChild(node);
  }

  /** Live page preview while the pointer / focus is on a control. */
  function attachPeek(node, spec) {
    const start = () => {
      activePeek = { spec, restart: start };
      const found = spec.peek.enter(ctx.section, get(spec));
      setPeekState(node, found === 0);
    };
    const stop = () => {
      if (activePeek?.spec === spec) endPeek();
    };
    node.addEventListener('mouseenter', start);
    node.addEventListener('mouseleave', stop);
    node.addEventListener('focusin', start);
    node.addEventListener('focusout', stop);
  }

  for (const sectionSpec of tab.sections || []) {
    const { section, body } = createSection({
      title: label(sectionSpec.titleKey),
      desc: label(sectionSpec.descKey),
    });
    section.dataset.xpFind = findId(sectionSpec);
    if (sectionSpec.showIf) visibility.push({ node: section, showIf: sectionSpec.showIf });
    for (const control of sectionSpec.controls) appendControl(body, control);
    rootEl.appendChild(section);
  }

  if (typeof tab.render === 'function') rootEl.appendChild(tab.render(ctx));

  refresh();
  return { root: rootEl, refresh, ctx };
}
