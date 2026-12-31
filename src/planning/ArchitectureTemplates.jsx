import { useId, useLayoutEffect, useRef, useState } from 'react';
import styles from '../../styles/Home.module.css';
import Icon from '../Icon.jsx';
import { PLANNING_TEMPLATES } from './templates.mjs';
import { planningServiceByKey } from './services.mjs';

function TemplateChoice({ template, onChoose, renderServiceIcon, compact }) {
  const nodes = template.services.map(([id, serviceKey, , col, row = 0], i) =>
    ({ id, serviceKey, col: col ?? i, row }));
  const width = Math.max(...nodes.map(node => node.col));
  const height = Math.max(...nodes.map(node => node.row));
  const position = new Map(nodes.map(({ id, col, row }) => [id, {
    x: width ? 12 + 76 * col / width : 50, y: height ? 23 + 54 * row / height : 50
  }]));
  return <button type="button" className={styles.templateChoice} onClick={event => onChoose(template, event)}>
    <span className={styles.templatePreview} aria-hidden="true">
      <svg width="100%" height="100%">
        {template.connections.map(([a, b]) => <line key={a + b} x1={position.get(a).x + '%'} y1={position.get(a).y + '%'}
          x2={position.get(b).x + '%'} y2={position.get(b).y + '%'}/>)}
      </svg>
      {nodes.map(({ id, serviceKey }) => <span key={id}
        style={{ left: position.get(id).x + '%', top: position.get(id).y + '%' }}>{renderServiceIcon(serviceKey)}</span>)}
    </span>
    <strong>{template.name}<Icon name="arrowRight"/></strong>
    {!compact && <span>{template.description}</span>}
  </button>;
}

export function PlannerStart({ onBrowse, onCreate, onImport, renderServiceIcon }) {
  const [error, setError] = useState('');
  return <div className={styles.plannerStart} onPointerDown={event => event.stopPropagation()}
    onClick={event => event.stopPropagation()}>
    <h2>Start an architecture</h2>
    <p>Drag a service onto the canvas or start with a template.</p>
    <div className={styles.templateChoices}>
      {PLANNING_TEMPLATES.slice(0, 3).map(template => <TemplateChoice compact key={template.id} template={template}
        onChoose={item => setError(onCreate(item) || '')} renderServiceIcon={renderServiceIcon}/>)}
    </div>
    {error && <p role="alert">{error}</p>}
    <div className={styles.actionsGroup}>
      <button className={styles.primaryBtn} type="button" aria-haspopup="dialog" onClick={onBrowse}>
        <Icon name="grid"/>Browse all {PLANNING_TEMPLATES.length} templates
      </button>
      <button type="button" className={styles.secondaryBtn} onClick={onImport}><Icon name="upload"/>Import JSON</button>
    </div>
  </div>;
}

export default function ArchitectureTemplates({ onCreate, onClose, renderServiceIcon }) {
  const titleId = useId();
  const descriptionId = useId();
  const dialogRef = useRef(null);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const matches = PLANNING_TEMPLATES.filter(template => {
    const terms = search.toLowerCase().trim().split(/\s+/);
    const fields = [template.name, template.description, ...template.services.map(([, key]) => planningServiceByKey.get(key).name)];
    const text = fields.join(' ').toLowerCase();
    return terms.every(term => text.includes(term));
  });

  useLayoutEffect(() => {
    if (!dialogRef.current.open) dialogRef.current.showModal();
  }, []);

  const dismiss = created => {
    dialogRef.current.close();
    onClose(created);
  };
  const choose = template => {
    const issue = onCreate(template);
    if (issue) setError(issue);
    else dismiss(true);
  };

  return <dialog ref={dialogRef} className={`${styles.importDialog} ${styles.templateDialog}`}
    aria-labelledby={titleId} aria-describedby={descriptionId}
    onCancel={event => { event.preventDefault(); dismiss(false); }}>
    <h2 id={titleId}>Architecture templates</h2>
    <p id={descriptionId}>Choose a starting point to create a separate architecture in your local library.</p>
    <label className={styles.analysisField}>
      <input type="search" aria-label="Search templates" placeholder="Search templates or AWS services" value={search}
        onChange={event => setSearch(event.target.value)}/>
    </label>
    {error && <p className={styles.templateError} role="alert">{error}</p>}
    <div className={styles.templateChoices}>
      {matches.map(template => <TemplateChoice key={template.id} template={template} onChoose={choose} renderServiceIcon={renderServiceIcon}/>)}
    </div>
    {!matches.length && <p role="status">No templates match this search.</p>}
    <div className={styles.dialogActions}>
      <button className={styles.secondaryBtn} type="button" onClick={() => dismiss(false)}>Cancel</button>
    </div>
  </dialog>;
}
