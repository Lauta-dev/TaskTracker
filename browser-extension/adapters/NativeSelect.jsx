import { toChildArray } from 'preact';

// Adapta la API Select/SelectTrigger/SelectValue/SelectContent/SelectItem de
// TaskTracker a un <select> nativo de un solo borde, sin ring de foco.
function findElement(nodes, predicate) {
  for (const node of toChildArray(nodes)) {
    if (!node || typeof node !== 'object') continue;
    if (predicate(node)) return node;
    if (node.props?.children) {
      const found = findElement(node.props.children, predicate);
      if (found) return found;
    }
  }
  return null;
}

export function Select({ value, onValueChange, children }) {
  const trigger = findElement(children, (n) => n.type === SelectTrigger);
  const content = findElement(children, (n) => n.type === SelectContent);
  const placeholderNode = findElement(trigger?.props?.children, (n) => n.type === SelectValue);
  const placeholder = placeholderNode?.props?.placeholder || 'Elegí…';
  const items = toChildArray(content?.props?.children)
    .filter((n) => n && n.type === SelectItem)
    .map((n) => String(n.props.value ?? ''));

  return (
    <select
      id={trigger?.props?.id}
      class="ext-select"
      value={value || ''}
      onChange={(e) => onValueChange?.(e.currentTarget.value)}
    >
      <option value="" disabled>{placeholder}</option>
      {items.map((item) => <option key={item} value={item}>{item}</option>)}
    </select>
  );
}

export function SelectTrigger() { return null; }
export function SelectValue() { return null; }
export function SelectContent() { return null; }
export function SelectItem() { return null; }
