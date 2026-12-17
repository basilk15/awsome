import { useEffect, useId, useRef, useState } from 'react';
import styles from '../../styles/Home.module.css';
import { serializeTerraformChangeSummary } from './terraformPlan.mjs';

const ACTION_LABELS = { delete: 'Deletions', replace: 'Replacements', update: 'Updates', create: 'Creations' };

export default function TerraformPlanReview({ review, onFinish, onClose }) {
  const dialogRef = useRef(null);
  const headingRef = useRef(null);
  const titleId = useId();
  const [addressFilter, setAddressFilter] = useState('');
  const [importError, setImportError] = useState('');
  const { name, changes, nodes, edges, incomplete, skippedResources, architectureIssue } = review;
  const hasGraph = nodes.length > 0;
  const totalCount = Object.values(changes).reduce((count, addresses) => count + addresses.length, 0);
  const query = addressFilter.trim() ? addressFilter.toLowerCase() : '';
  const visibleGroups = Object.entries(ACTION_LABELS).map(([action, label]) => {
    const addresses = query
      ? changes[action].filter(address => address.toLowerCase().includes(query))
      : changes[action];
    return { action, label, addresses };
  }).filter(({ addresses }) => !query || addresses.length > 0);
  const matchCount = visibleGroups.reduce((count, { addresses }) => count + addresses.length, 0);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog.open) dialog.showModal();
    headingRef.current.focus();
  }, []);

  const finish = (importGraph) => {
    const error = onFinish(importGraph);
    if (error) {
      setImportError(error);
      return;
    }
    dialogRef.current.close();
    onClose();
  };

  const exportChangeSummary = () => {
    const json = serializeTerraformChangeSummary(review);
    const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'awsome-terraform-change-summary.json';
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 0);
  };

  return <dialog ref={dialogRef} className={`${styles.importDialog} ${styles.terraformReview}`}
    aria-labelledby={titleId} onCancel={(event) => { event.preventDefault(); finish(false); }}>
    <h2 id={titleId} ref={headingRef} tabIndex={-1}>Review Terraform plan</h2>
    <p className={styles.importDestination}><strong>{name}</strong></p>
    <p>Planned changes to managed AWS resources</p>
    {incomplete ? <p>Terraform marked this plan incomplete.</p> : null}
    {totalCount ? <>
      <label className={`${styles.changeSearch} ${styles.terraformFilter}`}>
        Filter by resource address
        <input type="text" value={addressFilter} onChange={(event) => setAddressFilter(event.target.value)}
          autoComplete="off" autoCapitalize="none" spellCheck={false} />
      </label>
      <div className={styles.terraformFilterStatus} role="status">
        {query ? `${matchCount} of ${totalCount} changes match.` : null}
        {query && !matchCount ? ' Try a different address fragment or clear the filter.' : null}
      </div>
      {matchCount ? <div className={styles.terraformChanges} role="region" aria-label="Planned resource changes" tabIndex={0}>
        {visibleGroups.map(({ action, label, addresses }) => <div key={action} className={styles.terraformChangeGroup}>
          <h3>{label} <span>{addresses.length}</span></h3>
          {addresses.length ? <ul>
            {addresses.map((address, index) => <li key={index}><code>{address}</code></li>)}
          </ul> : null}
        </div>)}
      </div> : null}
    </> : <p className={styles.terraformImportNote}>No managed AWS deletions, replacements, updates, or creations.</p>}
    <p className={styles.terraformImportNote}>{architectureIssue || (hasGraph
      ? `Import ${nodes.length} ${nodes.length === 1 ? 'service' : 'services'} and ${edges.length} ${edges.length === 1 ? 'connection' : 'connections'} as a new architecture.`
      : 'The proposed architecture has no supported AWS services to import.')}</p>
    {skippedResources ? <p>The plan contains {skippedResources} unsupported AWS {skippedResources === 1 ? 'resource' : 'resources'}.</p> : null}
    {importError ? <div role="alert" className={`${styles.terraformImportNote} ${styles.planningFeedback} ${styles.planningFeedbackError}`}>{importError}</div> : null}
    <div className={`${styles.dialogActions} ${styles.terraformActions}`}>
      <button className={styles.secondaryBtn} type="button" onClick={exportChangeSummary}>Export change summary</button>
      <button className={styles.secondaryBtn} type="button" onClick={() => finish(false)}>{hasGraph ? 'Cancel' : 'Close'}</button>
      {hasGraph ? <button className={styles.primaryBtn} type="button" onClick={() => finish(true)}>Import architecture</button> : null}
    </div>
  </dialog>;
}
