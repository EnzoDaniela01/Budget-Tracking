import React, { useRef, useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { isCutoffDate, parsePesoCents, summarizePayday } from './paydayBudgetData';
import './paydayBudget.css';

const dateFormatter = new Intl.DateTimeFormat('en-PH', {
  dateStyle: 'long',
  timeZone: 'UTC',
});
const formatCutoffDate = date => dateFormatter.format(new Date(date));
const makeId = () => globalThis.crypto.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;
const saveError = 'Could not save changes. Check that browser storage is available and try again.';

const statusOptions = (
  <>
    <option value="Pending">Pending</option>
    <option value="Paid">Paid</option>
  </>
);

function PaydaySummary({ cutoff, money }) {
  const { total, paid, leftFromSalary, stillToPay } = summarizePayday(cutoff);
  const metrics = [
    ['Current budget', cutoff.currentBudgetCents],
    ['Expected salary', cutoff.expectedSalaryCents],
    ['Total payables', total],
    ['Left from salary', leftFromSalary],
    ['Paid so far', paid],
    ['Still to pay', stillToPay],
  ];
  return (
    <section aria-labelledby="payday-summary-title">
      <h3 id="payday-summary-title">Cutoff summary</h3>
      <dl className="payday-summary" aria-live="polite">
        {metrics.map(([label, cents]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd className={cents < 0 ? 'payday-negative' : undefined}>{money(cents)}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function PayablesTable({ payables, money, setStatus, openEditor }) {
  if (!payables.length) {
    return <p className="payday-empty">No payables for this cutoff. Add a payable to get started.</p>;
  }

  return (
    <>
      <p className="payday-scroll-hint">Scroll across to see status, notes, and actions.</p>
      <div className="payday-table-scroll" role="region" aria-label="Scrollable payables table" tabIndex={0}>
        <table className="payday-table" aria-labelledby="payday-payables-title">
          <thead>
            <tr>
              <th scope="col">Payable</th>
              <th scope="col" className="payday-amount">Amount</th>
              <th scope="col">Status</th>
              <th scope="col">Notes</th>
              <th scope="col">Actions</th>
            </tr>
          </thead>
          <tbody>
            {payables.map(payable => (
              <tr key={payable.id}>
                <th scope="row">{payable.name}</th>
                <td className="payday-amount">{money(payable.amountCents)}</td>
                <td>
                  <select
                    className="payday-status"
                    data-status={payable.status}
                    aria-label={`Status for ${payable.name}`}
                    value={payable.status}
                    onChange={event => setStatus(payable.id, event.target.value)}
                  >
                    {statusOptions}
                  </select>
                </td>
                <td>{payable.notes || '—'}</td>
                <td>
                  <div className="payday-row-actions">
                    <button type="button" aria-label={`Edit ${payable.name}`} onClick={event => openEditor(event, 'payable', payable)}>
                      Edit
                    </button>
                    <button type="button" className="payday-danger" aria-label={`Delete ${payable.name}`} onClick={event => openEditor(event, 'delete', payable)}>
                      Delete
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

function PaydayEditor({ editor, error, isDark, today, onSubmit, onClose, returnFocus }) {
  const { type, item } = editor;
  const isCutoff = type === 'cutoff';
  const deleting = type === 'delete';
  const title = deleting ? 'Delete Payable' : `${item ? 'Edit' : 'Add'} ${isCutoff ? 'Cutoff' : 'Payable'}`;
  const description = deleting
    ? `Remove ${item.name} from this cutoff?`
    : isCutoff ? 'Enter the payday date and amounts in Philippine pesos.' : 'Enter the bill details for the selected cutoff.';
  const pesoValue = cents => cents === undefined ? '' : String(cents / 100);

  return (
    <Dialog.Root open onOpenChange={open => { if (!open) onClose(); }}>
      <Dialog.Portal>
        <Dialog.Overlay className="radix-dialog-overlay" />
        <Dialog.Content
          className={`radix-dialog-content payday-ui payday-dialog ${isDark ? 'dark-mode-dialog' : ''}`}
          data-dark={isDark}
          onCloseAutoFocus={event => {
            event.preventDefault();
            returnFocus();
          }}
        >
          <Dialog.Title>{title}</Dialog.Title>
          <Dialog.Description>{description}</Dialog.Description>
          <form onSubmit={onSubmit} noValidate>
            {isCutoff && (
              <>
                <label>Cutoff date<input name="date" type="date" defaultValue={item?.date ?? today} required /></label>
                <label>Current budget (₱)<input name="currentBudget" inputMode="decimal" defaultValue={pesoValue(item?.currentBudgetCents)} required /></label>
                <label>Expected salary (₱)<input name="expectedSalary" inputMode="decimal" defaultValue={pesoValue(item?.expectedSalaryCents)} required /></label>
              </>
            )}
            {type === 'payable' && (
              <>
                <label>Payable name<input name="name" defaultValue={item?.name ?? ''} required /></label>
                <label>Amount (₱)<input name="amount" inputMode="decimal" defaultValue={pesoValue(item?.amountCents)} required /></label>
                <div className="payday-field">
                  <label htmlFor="payday-editor-status">Status</label>
                  <select id="payday-editor-status" name="status" defaultValue={item?.status ?? 'Pending'}>{statusOptions}</select>
                </div>
                <label>Notes (optional)<textarea name="notes" rows={3} defaultValue={item?.notes ?? ''} /></label>
              </>
            )}
            {error && <p className="payday-error" role="alert">{error}</p>}
            <div className="payday-dialog-actions">
              <Dialog.Close asChild><button type="button">Cancel</button></Dialog.Close>
              <button type="submit" className={deleting ? 'payday-danger-solid' : 'payday-primary'}>
                {deleting ? 'Delete payable' : isCutoff ? 'Save cutoff' : 'Save payable'}
              </button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}

export default function PaydayBudget({ budget, onSave, isDark, today, formatPeso }) {
  const [editor, setEditor] = useState(null);
  const [error, setError] = useState('');
  const [editorError, setEditorError] = useState('');
  const trigger = useRef(null);
  const addPayable = useRef(null);
  const cutoffs = [...budget.cutoffs].sort((a, b) => b.date.localeCompare(a.date));
  const selected = cutoffs.find(cutoff => cutoff.id === budget.selectedId) ?? cutoffs[0];
  const money = cents => formatPeso(cents / 100);

  const openEditor = (event, type, item) => {
    trigger.current = event.currentTarget;
    setEditorError('');
    setEditor({ type, item, cutoffId: selected?.id });
  };

  const save = (nextBudget) => {
    const saved = onSave(nextBudget);
    setError(saved ? '' : saveError);
  };

  const withCutoff = (cutoff) => ({
    selectedId: cutoff.id,
    cutoffs: budget.cutoffs.some(item => item.id === cutoff.id)
      ? budget.cutoffs.map(item => item.id === cutoff.id ? cutoff : item)
      : [...budget.cutoffs, cutoff],
  });

  const setStatus = (id, status) => {
    const payables = selected.payables.map(payable => payable.id === id ? { ...payable, status } : payable);
    save(withCutoff({ ...selected, payables }));
  };

  const submitEditor = (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const { type, item, cutoffId } = editor;
    let cutoff = budget.cutoffs.find(entry => entry.id === cutoffId);

    if (type === 'cutoff') {
      const date = form.get('date');
      const currentBudgetCents = parsePesoCents(form.get('currentBudget'));
      const expectedSalaryCents = parsePesoCents(form.get('expectedSalary'));
      if (!isCutoffDate(date)) return setEditorError('Enter a valid cutoff date.');
      if (budget.cutoffs.some(entry => entry.date === date && entry.id !== item?.id)) {
        return setEditorError('A cutoff already exists for this date.');
      }
      if (currentBudgetCents === null) return setEditorError('Enter a current budget of ₱0 or more with up to two decimal places.');
      if (expectedSalaryCents === null) return setEditorError('Enter an expected salary of ₱0 or more with up to two decimal places.');
      cutoff = { id: item?.id ?? makeId(), date, currentBudgetCents, expectedSalaryCents, payables: item ? cutoff.payables : [] };
    } else if (type === 'payable') {
      const name = form.get('name').trim();
      const amountCents = parsePesoCents(form.get('amount'));
      if (!name) return setEditorError('Enter a payable name.');
      if (!amountCents) return setEditorError('Enter an amount greater than ₱0 with up to two decimal places.');
      const payable = { id: item?.id ?? makeId(), name, amountCents, status: form.get('status'), notes: form.get('notes').trim() };
      const payables = item
        ? cutoff.payables.map(entry => entry.id === item.id ? payable : entry)
        : [...cutoff.payables, payable];
      cutoff = { ...cutoff, payables };
      if (!Number.isSafeInteger(summarizePayday(cutoff).total)) {
        return setEditorError('The total payables amount is too large. Enter a smaller amount.');
      }
    } else {
      cutoff = { ...cutoff, payables: cutoff.payables.filter(entry => entry.id !== item.id) };
    }

    if (!onSave(withCutoff(cutoff))) return setEditorError(saveError);
    setError('');
    setEditor(null);
  };

  return (
    <section className="payday-ui payday-budget" data-dark={isDark} aria-labelledby="payday-title">
      <header className="payday-heading">
        <h2 id="payday-title">Payday cutoff budgeting</h2>
        <button type="button" className="payday-primary" onClick={event => openEditor(event, 'cutoff')}>Add Cutoff</button>
      </header>
      <div className="payday-picker">
        <div className="payday-field">
          <label htmlFor="payday-cutoff-picker">Selected cutoff</label>
          <select
            id="payday-cutoff-picker"
            value={selected?.id ?? ''}
            disabled={!selected}
            onChange={event => save({ ...budget, selectedId: event.target.value })}
          >
            {!selected && <option value="">No cutoffs yet</option>}
            {cutoffs.map(cutoff => <option key={cutoff.id} value={cutoff.id}>{formatCutoffDate(cutoff.date)}</option>)}
          </select>
        </div>
        {selected && <button type="button" onClick={event => openEditor(event, 'cutoff', selected)}>Edit Cutoff</button>}
      </div>
      {error && <p className="payday-error" role="alert">{error}</p>}
      {selected ? (
        <>
          <PaydaySummary cutoff={selected} money={money} />
          <section className="payday-payables" aria-labelledby="payday-payables-title">
            <div className="payday-heading">
              <h3 id="payday-payables-title">Payables</h3>
              <button ref={addPayable} type="button" className="payday-primary" onClick={event => openEditor(event, 'payable')}>
                Add Payable
              </button>
            </div>
            <PayablesTable payables={selected.payables} money={money} setStatus={setStatus} openEditor={openEditor} />
          </section>
        </>
      ) : <p className="payday-empty">Add a cutoff to plan your salary and track upcoming bills.</p>}
      {editor && (
        <PaydayEditor
          editor={editor}
          error={editorError}
          isDark={isDark}
          today={today}
          onSubmit={submitEditor}
          onClose={() => setEditor(null)}
          returnFocus={() => (trigger.current?.isConnected ? trigger.current : addPayable.current)?.focus()}
        />
      )}
    </section>
  );
}
