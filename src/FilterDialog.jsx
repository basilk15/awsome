import { useEffect, useMemo, useRef, useState } from 'react';
import Icon from './Icon.jsx';
import { serviceSymbol } from './topologyCard.mjs';
import { filterLiveTopologyGraph } from './liveTopologyFilter.mjs';
import { filterView, MAX_VIEW_NAME, MAX_VIEW_QUERY, MAX_VIEWS, persistViews, toggleChoice } from './savedViews.mjs';
import styles from './FilterDialog.module.css';
import common from '../styles/Home.module.css';

const empty = { query: '', selectedTypes: [], selectedRegions: [] };

export default function FilterDialog({
  initial, graph, regions, services, resourceCounts, counts, includedIds, edgeIds,
  saved, onSave, onApply, onClose
}) {
  const ref = useRef(null);
  const [draft, setDraft] = useState(initial);
  const [tab, setTab] = useState('filters');
  const [name, setName] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [message, setMessage] = useState('');
  const { views, error } = saved;
  const { query, selectedRegions, selectedTypes } = draft;
  const hasFilters = Boolean(query.trim() || selectedTypes.length || selectedRegions.length);
  const choices = [...new Set([...Object.keys(resourceCounts), ...selectedTypes])];
  const regionOptions = [...new Set([...regions, ...selectedRegions])];
  const filtered = useMemo(() => filterLiveTopologyGraph(graph, {
    ...draft, includedIds, edgeIds, services, counts, defaultRegion: regions.length === 1 ? regions[0] : ''
  }), [draft, graph, includedIds, edgeIds, services, counts, regions]);

  useEffect(() => {
    const el = ref.current;
    el.showModal();
    el.querySelector('input[type=search]').focus();
    return () => el.close();
  }, []);

  function changeTab(tab) {
    setMessage('');
    setName(null);
    setDeleting(null);
    setTab(tab);
  }

  function saveView(event) {
    event.preventDefault();
    const view = filterView(name, draft);
    if (!view) return setMessage('Enter a view name and choose at least one filter.');
    if (views.some(item => item.name.toLowerCase() === view.name.toLowerCase())) {
      return setMessage('That view name is taken. Choose another name.');
    }
    const next = [view, ...views];
    const issue = persistViews(next);
    if (issue) return setMessage(issue);
    onSave(next);
    onApply(view);
  }

  function removeView(view) {
    const next = views.filter(item => item !== view);
    const issue = persistViews(next);
    if (issue) return setMessage(issue);
    setMessage('');
    setDeleting(null);
    onSave(next);
  }

  return <dialog ref={ref} aria-label="Filter resources" className={styles.dialog} onCancel={onClose}
    onKeyDown={event => {
      if (event.key === 'Escape' && !event.nativeEvent.isComposing) {
        event.preventDefault();
        onClose();
      }
    }}
    onClick={event => { if (event.target === ref.current) onClose(); }}>
    <div className={styles.body}>
      <header>
        <div className={styles.tabs} role="group" aria-label="Filter options">
          <button type="button" aria-pressed={tab === 'filters'} onClick={() => changeTab('filters')}>
            <Icon name="filter"/>Filters
          </button>
          <button type="button" aria-pressed={tab === 'saved'} onClick={() => changeTab('saved')}>
            <Icon name="bookmark"/>Saved views <small>{views.length}</small>
          </button>
        </div>
        <button type="button" className={common.closeButton} aria-label="Close filters" onClick={onClose}>
          <Icon name="close"/>
        </button>
      </header>
      <div className={styles.scroll}>
        {tab === 'filters' ? <>
          <label className={styles.search}>
            <Icon name="search" size={17}/>
            <input type="search" value={query} maxLength={MAX_VIEW_QUERY} aria-label="Filter query"
              placeholder="Search names, IDs or properties" onChange={event => setDraft({ ...draft, query: event.target.value })}
              onKeyDown={event => {
                if (event.key === 'Enter' && !event.nativeEvent.isComposing) onApply(draft);
              }}/>
          </label>
          <details className={styles.help}>
            <summary>Search tips</summary>
            <p>Combine words, quote a phrase, or add a minus sign to exclude a match. Try
              {' '}<code>name:"API server"</code>, <code>type:ec2</code>, <code>id:i-</code>, <code>region:west</code>,
              {' '}<code>detail:postgres</code> or <code>-name:test</code>.</p>
            <p><code>links:0</code> finds isolated resources. <code>links:&gt;=3</code> finds resources with three or more connections in the full scan.</p>
          </details>
          <section>
            <h3>Resource types <small>{selectedTypes.length ? selectedTypes.length + ' selected' : 'All'}</small></h3>
            <div className={styles.choices}>
              {choices.map(type => <button type="button" key={type} aria-pressed={selectedTypes.includes(type)}
                onClick={() => setDraft({ ...draft, selectedTypes: toggleChoice(selectedTypes, type) })}>
                <img width={23} height={23} src={serviceSymbol(type, services[type]?.fallbackColor || '#65708b')} alt=""/>
                <span>{services[type]?.heading || type}</span>
                <small>{resourceCounts[type] || 0}</small>
              </button>)}
            </div>
          </section>
          {regionOptions.length > 1 && <section>
            <h3>Regions <small>{selectedRegions.length ? selectedRegions.length + ' selected' : 'All'}</small></h3>
            <div className={styles.regions}>
              {regionOptions.map(region => <button type="button" key={region} aria-pressed={selectedRegions.includes(region)}
                onClick={() => setDraft({ ...draft, selectedRegions: toggleChoice(selectedRegions, region) })}>
                {selectedRegions.includes(region) && <Icon name="check" size={14}/>}{region}
              </button>)}
            </div>
          </section>}
        </> : <>
          <p>Views reuse your search, resource types and regions on any scan. Applying one clears the current focus and shows matches from the full scan.</p>
          {!views.length && <div className={styles.empty}>
            <Icon name="bookmark" size={30}/>
            <strong>No saved views yet</strong>
            <p>Choose filters, then save a view to use it again on this device.</p>
            <button type="button" className={common.secondaryBtn} onClick={() => changeTab('filters')}>Choose filters</button>
          </div>}
          {views.map(view => <div key={view.name} className={styles.saved}>
            <button type="button" aria-label={'Apply view ' + view.name} onClick={() => onApply(view, true)}>
              <strong>{view.name}</strong>
              <small>{[view.query, ...view.selectedTypes.map(type => services[type]?.heading || type), ...view.selectedRegions].filter(Boolean).join(' · ')}</small>
            </button>
            {deleting === view ? <>
              <button type="button" className={common.quietBtn} onClick={() => setDeleting(null)}>Cancel</button>
              <button type="button" className={common.dangerBtn} onClick={() => removeView(view)}>Delete view</button>
            </> : <button type="button" className={common.quietBtn} aria-label={'Delete view ' + view.name}
              onClick={() => setDeleting(view)}><Icon name="trash"/></button>}
          </div>)}
        </>}
      </div>
      {(error || message) && <p className={styles.error} role="alert">{error || message}</p>}
      {tab === 'filters' && <footer>
        <div className={styles.matches}>
          <span role="status">{filtered.nodes.length} of {graph.nodes.length} resources
            {includedIds && ' · Current selection'}</span>
          <button type="button" className={common.quietBtn} disabled={!hasFilters}
            onClick={() => { setDraft(empty); setName(null); setMessage(''); }}>Reset</button>
        </div>
        {name === null ? <div className={styles.buttons}>
          <button type="button" className={common.secondaryBtn} disabled={!hasFilters || Boolean(error)}
            onClick={() => views.length >= MAX_VIEWS ? setMessage('Delete a saved view to make room.') : setName('')}>
            <Icon name="bookmark"/>Save view
          </button>
          <button type="button" className={common.primaryBtn} onClick={() => onApply(draft)}>Apply filters</button>
        </div> : <form className={styles.save} onSubmit={saveView}>
          <input autoFocus aria-label="View name" placeholder="View name" maxLength={MAX_VIEW_NAME} value={name}
            onChange={event => { setName(event.target.value); setMessage(''); }}/>
          <button type="button" className={common.quietBtn} onClick={() => { setName(null); setMessage(''); }}>Cancel</button>
          <button className={common.primaryBtn} disabled={!name.trim() || !hasFilters}>Save and apply</button>
          <small>Stores the query, resource types and regions on this device.</small>
        </form>}
      </footer>}
    </div>
  </dialog>;
}
