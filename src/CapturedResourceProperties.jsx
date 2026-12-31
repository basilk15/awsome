function formatDetailValue(value) {
  if (Array.isArray(value)) return value.map(formatDetailValue).join(', ');
  if (value && typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

export default function CapturedResourceProperties({ details, showEmpty = false }) {
  const fields = Object.entries(details || {}).filter(([, value]) =>
    value !== null && value !== undefined && value !== '');
  if (!fields.length && showEmpty) {
    return <div><dt>Captured properties</dt><dd>None recorded in this scan.</dd></div>;
  }
  return fields.map(([key, value]) => <div key={key}><dt>{key}</dt><dd>{formatDetailValue(value)}</dd></div>);
}
