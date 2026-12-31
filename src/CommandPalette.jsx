import { useEffect, useMemo, useRef, useState } from 'react';
import Icon from './Icon.jsx';
import { serviceSymbol } from './topologyCard.mjs';
import { getLiveTopologyNodeType } from './liveTopologyFilter.mjs';
import { resourceInventoryRows } from './resourceInventory.mjs';
import styles from './CommandPalette.module.css';

export default function CommandPalette({ actions, graph, context, services, onResource, onClose }) {
  const dialog = useRef(null);
  const list = useRef(null);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const resources = useMemo(() => resourceInventoryRows(graph?.nodes || [], context, services)
    .map((row, i) => ({
      title: row.name,
      detail: [row.type, row.region, row.id, row.targetAvailabilityZone].filter(Boolean).join(' · '),
      group: 'Resources',
      resource: graph.nodes[i].data,
      color: row.color
    })), [graph, context, services]);
  const terms = query.toLowerCase().trim().split(/\s+/);
  const matches = [...actions, ...resources].filter(item => {
    const text = [item.title, item.group, item.detail].join(' ').toLowerCase();
    return terms.every(term => text.includes(term));
  });
  const results = matches.slice(0, 60);
  const selected = Math.min(active, results.length - 1);

  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => element.close();
  }, []);
  useEffect(() => {
    list.current.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [selected, query]);

  function choose(item) {
    if (!item) return;
    dialog.current.close();
    onClose();
    if (item.resource) onResource(item.resource);
    else item.run();
  }

  return <dialog className={styles.dialog} ref={dialog} aria-label="Quick actions"
    onClick={event => { if (event.target === dialog.current) onClose(); }}
    onCancel={onClose} onKeyDown={event => {
      event.stopPropagation();
      if (event.key === 'Escape' && !event.nativeEvent.isComposing) {
        event.preventDefault();
        onClose();
      }
    }}>
    <div>
      <div className={styles.search}>
        <Icon name="search" size={22}/>
        <input type="search" aria-label="Search commands and resources" placeholder="Search commands and resources…"
          role="combobox" aria-expanded="true" aria-controls="commands" aria-autocomplete="list"
          aria-activedescendant={selected >= 0 ? 'command-' + selected : undefined}
          value={query} onChange={event => { setQuery(event.target.value); setActive(0); }}
          onKeyDown={event => {
            if (event.nativeEvent.isComposing || !results.length) return;
            if (event.key === 'Enter') {
              // Closing a native dialog restores the previously focused button.
              // Don't let this Enter also trigger that button.
              event.preventDefault();
              choose(results[selected]);
            }
            else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
              event.preventDefault();
              setActive((selected + (event.key === 'ArrowDown' ? 1 : -1) + results.length) % results.length);
            }
          }}/>
        <button type="button" onClick={onClose} aria-label="Esc, close quick actions">Esc</button>
      </div>
      <div role="listbox" id="commands" ref={list} aria-label="Results" className={styles.list}>
        {results.map((item, i) => <div role="presentation" key={i}>
          {item.group !== results[i - 1]?.group && <h3 aria-hidden="true">{item.group}</h3>}
          <div role="option" aria-selected={i === selected} id={'command-' + i} onClick={() => choose(item)}>
            {item.resource ? <img alt="" width="24" height="24" src={serviceSymbol(getLiveTopologyNodeType(item.resource), item.color || '#596689')}/> : <Icon name={item.icon} size={18}/>}
            <div>{item.title}{item.detail && <small>{item.detail}</small>}</div>
            {item.shortcut && <kbd>{item.shortcut}</kbd>}
          </div>
        </div>)}
      </div>
      {!results.length && <p role="status">No results. Try a service, region or resource ID.</p>}
      {matches.length > results.length && <p role="status">Showing {results.length} of {matches.length}. Type more to narrow results.</p>}
      <footer><span>↑ ↓ &nbsp; Navigate</span><span>Enter &nbsp; Select</span></footer>
    </div>
  </dialog>;
}
