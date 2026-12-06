import React, { useMemo, useState } from 'react';
import {
  Ban,
  CheckCircle2,
  FileSpreadsheet,
  FolderPlus,
  Loader2,
  Search,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useOutreach } from '../context/OutreachContext';
import { parseRawTextContacts, parseSpreadsheetFile } from '../utils/contactParser';
import { CompanyLogoTile } from './ConsoleUi';
import { FindLeadsView } from './FindLeadsView';

export function AudienceView() {
  const {
    contacts,
    segments,
    campaigns,
    dncList,
    accounts,
    findLeadsOpen,
    setFindLeadsOpen,
    addContacts,
    saveSegment,
    assignSegmentToContacts,
    validateWorkspaceContacts,
    enrichContactsWithWebsites,
    bulkAddToDnc,
    removeContact,
    bulkDeleteContacts,
    createCampaign,
    setActiveNav,
    pushToast,
  } = useOutreach();

  const [selectedSegment, setSelectedSegment] = useState<string>('All');
  const [search, setSearch] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [rawPaste, setRawPaste] = useState('');
  const [importSummary, setImportSummary] = useState<{
    added: number;
    dups: number;
    invalid: number;
    dnc: number;
  } | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [targetCampaignId] = useState('');

  const filteredContacts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return contacts.filter((c) => {
      if (selectedSegment === 'Verified' && c.validationStatus !== 'valid') return false;
      if (selectedSegment === 'Replied' && c.status !== 'replied') return false;
      if (selectedSegment !== 'All' && selectedSegment !== 'Verified' && selectedSegment !== 'Replied') {
        if (c.segment !== selectedSegment) return false;
      }
      if (!q) return true;
      return (
        c.email.toLowerCase().includes(q) ||
        c.company.toLowerCase().includes(q) ||
        c.first_name.toLowerCase().includes(q) ||
        (c.industry || '').toLowerCase().includes(q)
      );
    });
  }, [contacts, search, selectedSegment]);

  if (findLeadsOpen) {
    return <FindLeadsView onBack={() => setFindLeadsOpen(false)} />;
  }

  const allSelected =
    filteredContacts.length > 0 && filteredContacts.every((c) => selectedIds.includes(c.id));

  const toggleAll = () => {
    setConfirmBulkDelete(false);
    if (allSelected) {
      setSelectedIds([]);
    } else {
      setSelectedIds(filteredContacts.map((c) => c.id));
    }
  };

  const toggleOne = (id: string) => {
    setConfirmBulkDelete(false);
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const handleSpreadsheetUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const existing = new Set(contacts.map((c) => c.email.toLowerCase()));
      const dnc = new Set(dncList.map((d) => d.email.toLowerCase()));
      const parsed = await parseSpreadsheetFile(file, existing, dnc);
      if (parsed.validContacts.length > 0) addContacts(parsed.validContacts);
      setImportSummary({
        added: parsed.validContacts.length,
        dups: parsed.duplicatesRemoved,
        invalid: parsed.invalidSyntaxCount,
        dnc: parsed.dncSkippedCount,
      });
    } catch (err: unknown) {
      pushToast({
        tone: 'error',
        title: 'Import failed',
        message: err instanceof Error ? err.message : 'Unable to read file.',
      });
    }
  };

  const handlePasteImport = () => {
    const existing = new Set(contacts.map((c) => c.email.toLowerCase()));
    const dnc = new Set(dncList.map((d) => d.email.toLowerCase()));
    const parsed = parseRawTextContacts(rawPaste, existing, dnc);
    if (parsed.validContacts.length > 0) addContacts(parsed.validContacts);
    setImportSummary({
      added: parsed.validContacts.length,
      dups: parsed.duplicatesRemoved,
      invalid: parsed.invalidSyntaxCount,
      dnc: parsed.dncSkippedCount,
    });
    setRawPaste('');
  };

  const handleBulkVerify = async () => {
    setBusyAction('verify');
    try {
      const res = await validateWorkspaceContacts(false);
      pushToast({
        tone: 'success',
        title: `Verified ${res.validatedCount} contacts`,
        message: `${res.validCount} valid · ${res.riskyCount} risky · ${res.invalidCount} invalid.`,
      });
    } catch (err: unknown) {
      pushToast({
        tone: 'error',
        title: 'Verification failed',
        message: err instanceof Error ? err.message : 'Unable to verify contacts.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleBulkEnrich = async () => {
    setBusyAction('enrich');
    try {
      const res = await enrichContactsWithWebsites(selectedIds);
      pushToast({
        tone: 'success',
        title: `Enriched ${res.enrichedCount} leads`,
        message: 'Added website tech stack & why-they-fit context.',
      });
    } catch (err: unknown) {
      pushToast({
        tone: 'error',
        title: 'Enrichment failed',
        message: err instanceof Error ? err.message : 'Unable to enrich selected leads.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  const handleAddToCampaign = async () => {
    if (selectedIds.length === 0) return;
    if (targetCampaignId) {
      const camp = campaigns.find((c) => c.id === targetCampaignId);
      if (camp) {
        const mergedIds = Array.from(new Set([...camp.contactIds, ...selectedIds]));
        const created = createCampaign({
          name: `${camp.name} (+${selectedIds.length})`,
          status: 'draft',
          senderAccountIds: camp.senderAccountIds,
          contactIds: mergedIds,
          useAiVariation: camp.useAiVariation,
          steps: camp.steps,
        });
        pushToast({ tone: 'success', title: `Created "${created.name}"`, message: `${selectedIds.length} leads added.` });
        setActiveNav('campaigns');
      }
      return;
    }
    const created = createCampaign({
      name: `Audience Batch (${selectedIds.length} leads)`,
      status: 'draft',
      senderAccountIds: accounts.filter((a) => a.health === 'healthy').map((a) => a.id),
      contactIds: selectedIds,
      useAiVariation: true,
      steps: [
        {
          stepNumber: 1,
          delayDays: 0,
          subject: 'Quick question for {company}',
          body: 'Hi {first_name},\n\n{custom_1}\n\nOpen to a brief 2-bullet note on how we help similar teams?',
          enabled: true,
        },
      ],
    });
    pushToast({ tone: 'success', title: `Draft "${created.name}" ready`, message: 'Open Campaigns to review & launch.' });
    setActiveNav('campaigns');
  };

  return (
    <div className="space-y-6 pb-20">
      <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-[#23262b]">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[#e8e9eb]">
            Audience
          </h1>
          <p className="text-xs sm:text-[13px] text-[#8a8f98] mt-1">
            {contacts.length} total leads · {contacts.filter((c) => c.validationStatus === 'valid').length} DNS verified
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setImportOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#17191d] hover:bg-[#1d2026] border border-[#23262b] text-xs font-medium text-[#e8e9eb] whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5 text-[#8a8f98]" />
            Import CSV / Excel
          </button>
          <button
            type="button"
            onClick={() => setFindLeadsOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#c6f432] hover:brightness-105 text-[#0b0c0e] text-xs font-semibold whitespace-nowrap"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Find leads with Dmail
          </button>
        </div>
      </header>

      {/* Segment Filter Chips & Search */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 md:pb-0 scroll-dark">
          {['All', 'Verified', 'Replied', ...segments.map((s) => s.name)].map((seg) => (
            <button
              key={seg}
              type="button"
              onClick={() => setSelectedSegment(seg)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                selectedSegment === seg
                  ? 'bg-[#e8e9eb] text-[#0b0c0e]'
                  : 'bg-[#121316] text-[#8a8f98] hover:text-[#e8e9eb] border border-[#23262b]'
              }`}
            >
              {seg}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-64 shrink-0">
          <Search className="w-3.5 h-3.5 text-[#5b6068] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter leads, companies..."
            className="w-full pl-8 pr-3 py-2 rounded-lg bg-[#121316] border border-[#23262b] focus:border-[#c6f432] focus:outline-none text-xs text-[#e8e9eb] placeholder-[#5b6068]"
          />
        </div>
      </div>

      {/* Contacts Table */}
      <div className="rounded-xl bg-[#121316] border border-[#23262b] overflow-x-auto scroll-dark">
        <table className="w-full text-left border-collapse min-w-[740px]">
          <thead>
            <tr className="border-b border-[#23262b] mono text-[10px] uppercase tracking-wider text-[#5b6068]">
              <th className="py-3 px-4 w-10">
                <input
                  type="checkbox"
                  aria-label="Select all contacts"
                  checked={allSelected}
                  onChange={toggleAll}
                  className="accent-[#c6f432]"
                />
              </th>
              <th className="py-3 px-3">Company / Lead</th>
              <th className="py-3 px-3">Email &amp; DNS</th>
              <th className="py-3 px-3">Why they fit</th>
              <th className="py-3 px-3">Source</th>
              <th className="py-3 px-4 text-right">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#23262b] text-xs">
            {filteredContacts.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-12 px-4 text-center text-[#8a8f98]">
                  No contacts match this view. Click <span className="text-[#c6f432]">Find leads with Dmail</span> or import a CSV/Excel list.
                </td>
              </tr>
            ) : (
              filteredContacts.slice(0, 150).map((c) => {
                const checked = selectedIds.includes(c.id);
                return (
                  <tr
                    key={c.id}
                    className={`group ${checked ? 'bg-[#17191d]' : 'hover:bg-[#17191d]/60'}`}
                  >
                    <td className="py-3 px-4">
                      <input
                        type="checkbox"
                        aria-label={`Select ${c.company || c.email}`}
                        checked={checked}
                        onChange={() => toggleOne(c.id)}
                        className="accent-[#c6f432]"
                      />
                    </td>
                    <td className="py-3 px-3">
                      <div className="flex items-center gap-2.5">
                        <CompanyLogoTile company={c.company} website={c.website} email={c.email} size="sm" />
                        <div className="min-w-0">
                          <div className="font-medium text-[#e8e9eb] truncate max-w-[180px]">{c.company}</div>
                          <div className="text-[11px] text-[#8a8f98] truncate max-w-[180px]">
                            {c.first_name} {c.last_name || ''} {c.role ? `· ${c.role}` : ''}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      <div className="text-[#e8e9eb]">{c.email}</div>
                      <div className="mono text-[10px] mt-0.5">
                        {c.validationStatus === 'valid' ? (
                          <span className="text-[#c6f432]">verified · {c.mxProvider || 'MX'}</span>
                        ) : c.validationStatus === 'risky_role' ? (
                          <span className="text-[#f2b33d]">role inbox</span>
                        ) : c.validationStatus ? (
                          <span className="text-[#f16b6b]">{c.validationStatus}</span>
                        ) : (
                          <span className="text-[#5b6068]">unverified</span>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-3 max-w-[240px]">
                      <p className="text-[11px] text-[#8a8f98] truncate">
                        {c.why_fit || c.custom_1 || `${c.industry || 'B2B'} · ${c.location || 'Remote'}`}
                      </p>
                    </td>
                    <td className="py-3 px-3 text-[11px] text-[#5b6068] truncate max-w-[140px]">
                      {c.lead_source}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center justify-end gap-2">
                        <span
                          className={`mono text-[11px] ${
                            c.status === 'replied' || c.status === 'won'
                              ? 'text-[#c6f432]'
                              : c.status === 'dnc' || c.status === 'bounced' || c.status === 'unsubscribed'
                                ? 'text-[#f16b6b]'
                                : 'text-[#8a8f98]'
                          }`}
                        >
                          {c.status}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            removeContact(c.id);
                            setSelectedIds((prev) => prev.filter((id) => id !== c.id));
                            setConfirmBulkDelete(false);
                            pushToast({
                              tone: 'info',
                              title: 'Contact removed',
                              message: `${c.company || c.email} deleted from Audience.`,
                            });
                          }}
                          aria-label={`Delete ${c.company || c.email}`}
                          title="Delete contact"
                          className="p-1 rounded text-[#5b6068] hover:text-[#f16b6b] hover:bg-[#1d2026] opacity-100 md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100 transition-opacity"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Sticky Bulk Action Bar centered cleanly over content viewport */}
      {selectedIds.length > 0 && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 md:left-[calc(50%+104px)] z-40 rounded-xl bg-[#17191d] border border-[#2c2f35] shadow-2xl px-3.5 py-2 flex items-center gap-2 max-w-[calc(100vw-2rem)] md:max-w-[calc(100vw-240px)] overflow-x-auto scroll-dark whitespace-nowrap">
          <span className="mono text-xs text-[#c6f432] pr-2 border-r border-[#2c2f35] shrink-0">
            {selectedIds.length} selected
          </span>

          <button
            type="button"
            onClick={() => void handleAddToCampaign()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#c6f432] text-[#0b0c0e] text-xs font-semibold shrink-0"
          >
            <Send className="w-3 h-3" />
            Add to campaign
          </button>

          <button
            type="button"
            disabled={busyAction !== null}
            onClick={() => void handleBulkVerify()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#121316] border border-[#23262b] text-xs text-[#e8e9eb] shrink-0"
          >
            {busyAction === 'verify' ? <Loader2 className="w-3 h-3 animate-spin" /> : <ShieldCheck className="w-3 h-3 text-[#c6f432]" />}
            Verify
          </button>

          <button
            type="button"
            disabled={busyAction !== null}
            onClick={() => void handleBulkEnrich()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#121316] border border-[#23262b] text-xs text-[#e8e9eb] shrink-0"
          >
            {busyAction === 'enrich' ? <Loader2 className="w-3 h-3 animate-spin" /> : <Sparkles className="w-3 h-3 text-[#c6f432]" />}
            Enrich
          </button>

          <button
            type="button"
            onClick={() => {
              const name = `Segment ${new Date().toLocaleDateString()}`;
              saveSegment({ name, filters: {} });
              assignSegmentToContacts(selectedIds, name);
              pushToast({ tone: 'success', title: `Created "${name}"`, message: `${selectedIds.length} leads assigned.` });
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#121316] border border-[#23262b] text-xs text-[#e8e9eb] shrink-0"
          >
            <FolderPlus className="w-3 h-3 text-[#8a8f98]" />
            Segment
          </button>

          <button
            type="button"
            onClick={() => {
              bulkAddToDnc(selectedIds, 'Bulk marked Do Not Contact');
              setSelectedIds([]);
              setConfirmBulkDelete(false);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#121316] border border-[#23262b] text-xs text-[#8a8f98] hover:text-[#f16b6b] shrink-0"
          >
            <Ban className="w-3 h-3" />
            DNC
          </button>

          <button
            type="button"
            onClick={() => {
              if (!confirmBulkDelete) {
                setConfirmBulkDelete(true);
                return;
              }
              const count = selectedIds.length;
              bulkDeleteContacts(selectedIds);
              setSelectedIds([]);
              setConfirmBulkDelete(false);
              pushToast({
                tone: 'info',
                title: `Deleted ${count} contact${count === 1 ? '' : 's'}`,
                message: 'Removed from Audience and halted any queued sends.',
              });
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs shrink-0 transition-colors ${
              confirmBulkDelete
                ? 'bg-[#f16b6b]/15 border-[#f16b6b]/50 text-[#f16b6b] font-medium'
                : 'bg-[#121316] border-[#23262b] text-[#8a8f98] hover:text-[#f16b6b] hover:border-[#f16b6b]/40'
            }`}
          >
            <Trash2 className="w-3 h-3" />
            {confirmBulkDelete ? `Confirm delete (${selectedIds.length})` : 'Delete'}
          </button>

          <button
            type="button"
            onClick={() => {
              setSelectedIds([]);
              setConfirmBulkDelete(false);
            }}
            className="p-1.5 text-[#5b6068] hover:text-[#e8e9eb] shrink-0"
            aria-label="Clear selection"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* CSV / Excel Import Drawer Modal */}
      {importOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-xl bg-[#121316] border border-[#23262b] p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FileSpreadsheet className="w-4 h-4 text-[#c6f432]" />
                <h2 className="text-base font-semibold text-[#e8e9eb]">Import CSV or Excel (.xlsx)</h2>
              </div>
              <button
                type="button"
                onClick={() => setImportOpen(false)}
                className="p-1 text-[#8a8f98] hover:text-[#e8e9eb]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <label className="block rounded-lg border border-dashed border-[#2c2f35] hover:border-[#c6f432]/50 p-5 text-center cursor-pointer transition-colors">
              <Upload className="w-5 h-5 text-[#8a8f98] mx-auto mb-2" />
              <div className="text-xs font-medium text-[#e8e9eb]">Upload .xlsx, .csv, or .txt</div>
              <div className="text-[11px] text-[#5b6068] mt-0.5">
                Deduplicates automatically and respects Do Not Contact
              </div>
              <input
                type="file"
                accept=".csv,.xlsx,.txt"
                onChange={handleSpreadsheetUpload}
                className="hidden"
              />
            </label>

            <div className="space-y-2">
              <label className="block text-xs text-[#8a8f98]">Or paste rows directly</label>
              <textarea
                rows={4}
                value={rawPaste}
                onChange={(e) => setRawPaste(e.target.value)}
                placeholder={'email,first_name,company,website\nalex@acme.io,Alex,Acme,https://acme.io'}
                className="w-full px-3 py-2 rounded-lg bg-[#0b0c0e] border border-[#23262b] text-xs font-mono text-[#e8e9eb] placeholder-[#5b6068]"
              />
              <button
                type="button"
                onClick={handlePasteImport}
                disabled={!rawPaste.trim()}
                className="px-3.5 py-2 rounded-lg bg-[#c6f432] text-[#0b0c0e] text-xs font-semibold disabled:opacity-40"
              >
                Import pasted rows
              </button>
            </div>

            {importSummary && (
              <div className="rounded-lg bg-[#0b0c0e] border border-[#23262b] p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="inline-flex items-center gap-1.5 text-[#c6f432]">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Added {importSummary.added}
                </span>
                <span className="mono text-[11px] text-[#8a8f98]">
                  {importSummary.dups} dup · {importSummary.invalid} invalid · {importSummary.dnc} DNC skipped
                </span>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
