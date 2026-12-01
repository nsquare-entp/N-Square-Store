'use client';

import React, { useState } from 'react';
import {
  Video,
  Plus,
  Trash2,
  Edit2,
  ExternalLink,
  Calendar,
  Clock,
  Save,
  X,
  Loader2,
  Users,
  Rocket,
  Sparkles,
} from 'lucide-react';
import {
  PartnerPlatformConfig,
  SharedMeetingItem,
  SharedMeetingKind,
  MeetingAudience,
  MeetingCadence,
} from '../../types/partnerConfig';
import { adminFetch } from '../../utils/adminFetch';

interface PartnerSharedMeetingsManagerProps {
  config: PartnerPlatformConfig;
  onConfigUpdated: (config: PartnerPlatformConfig) => void;
  showToast: (msg: string) => void;
}

const KIND_LABELS: Record<SharedMeetingKind, string> = {
  VES: 'Sunday VES (Launched + BP1/BP2)',
  FNH: 'FNH — Friday Night Hangout (Launched Only)',
  OCCASIONAL: 'Occasional / Monthly Meeting',
};

const CADENCE_LABELS: Record<MeetingCadence, string> = {
  WEEKLY: 'Weekly',
  MONTHLY: 'Monthly',
  ONE_TIME: 'Special Date',
};

function resolveEffectiveKind(m: SharedMeetingItem): SharedMeetingKind {
  if (m.meetingKind) return m.meetingKind;
  if (m.audience === 'BP1' || m.audience === 'BP2' || m.audience === 'ALL') return 'VES';
  if (/fnh|friday/i.test(m.title)) return 'FNH';
  return 'OCCASIONAL';
}

export default function PartnerSharedMeetingsManager({
  config,
  onConfigUpdated,
  showToast,
}: PartnerSharedMeetingsManagerProps) {
  const meetings = config.sharedMeetings || [];
  const [kindFilter, setKindFilter] = useState<'ALL_VIEW' | SharedMeetingKind>('ALL_VIEW');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [draft, setDraft] = useState<{
    meetingKind: SharedMeetingKind;
    title: string;
    cadence: MeetingCadence;
    scheduledDate: string;
    scheduleLabel: string;
    meetingTime: string;
    meetingLink: string;
    meetingPasscode: string;
    meetingNote: string;
    allowCandidateBp: boolean;
    active: boolean;
  }>({
    meetingKind: 'VES',
    title: 'Sunday VES',
    cadence: 'WEEKLY',
    scheduledDate: '',
    scheduleLabel: 'Every Sunday',
    meetingTime: '7:30 PM IST',
    meetingLink: '',
    meetingPasscode: '',
    meetingNote: '',
    allowCandidateBp: true,
    active: true,
  });

  const handleSelectKindPreset = (kind: SharedMeetingKind) => {
    if (kind === 'VES') {
      setDraft((prev) => ({
        ...prev,
        meetingKind: 'VES',
        title: prev.title && prev.meetingKind === 'VES' ? prev.title : 'Sunday VES',
        cadence: 'WEEKLY',
        scheduleLabel: 'Every Sunday',
        allowCandidateBp: true,
      }));
    } else if (kind === 'FNH') {
      setDraft((prev) => ({
        ...prev,
        meetingKind: 'FNH',
        title:
          prev.title && prev.meetingKind === 'FNH'
            ? prev.title
            : 'Friday Night Hangout (FNH)',
        cadence: 'WEEKLY',
        scheduleLabel: 'Every Friday',
        allowCandidateBp: false,
      }));
    } else {
      setDraft((prev) => ({
        ...prev,
        meetingKind: 'OCCASIONAL',
        title: prev.meetingKind === 'OCCASIONAL' ? prev.title : '',
        cadence: 'ONE_TIME',
        scheduleLabel: '',
        allowCandidateBp: false,
      }));
    }
  };

  const resetForm = () => {
    setEditingId(null);
    setDraft({
      meetingKind: 'VES',
      title: 'Sunday VES',
      cadence: 'WEEKLY',
      scheduledDate: '',
      scheduleLabel: 'Every Sunday',
      meetingTime: '7:30 PM IST',
      meetingLink: '',
      meetingPasscode: '',
      meetingNote: '',
      allowCandidateBp: true,
      active: true,
    });
  };

  const persistMeetings = async (nextList: SharedMeetingItem[], successMsg: string) => {
    setSaving(true);
    try {
      const res = await adminFetch('/api/partners/config', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'saveSharedMeetings',
          sharedMeetings: nextList,
        }),
      });
      const data = await res.json();
      if (res.ok && data.config) {
        onConfigUpdated(data.config);
        showToast(successMsg);
      } else {
        showToast(data.error || 'Failed to save shared meetings');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleSave = async () => {
    if (!draft.title.trim() || !draft.meetingLink.trim()) {
      showToast('Enter both a Meeting Title and Zoom/Meet Link.');
      return;
    }

    const audience: MeetingAudience =
      draft.meetingKind === 'VES' || draft.allowCandidateBp ? 'ALL' : 'LAUNCHED_PARTNERS';

    const now = new Date().toISOString();
    const cleanItem: SharedMeetingItem = {
      id: editingId || `MTG-${Date.now().toString(36).toUpperCase()}`,
      title: draft.title.trim(),
      meetingKind: draft.meetingKind,
      audience,
      cadence: draft.cadence,
      scheduledDate: draft.scheduledDate || undefined,
      scheduleLabel: draft.scheduleLabel.trim() || undefined,
      meetingTime: draft.meetingTime.trim() || '7:30 PM IST',
      meetingLink: draft.meetingLink.trim(),
      meetingPasscode: draft.meetingPasscode.trim() || undefined,
      meetingNote: draft.meetingNote.trim() || undefined,
      active: draft.active,
      updatedAt: now,
    };

    const nextList = editingId
      ? meetings.map((m) => (m.id === editingId ? cleanItem : m))
      : [cleanItem, ...meetings];

    await persistMeetings(
      nextList,
      editingId ? 'Meeting schedule updated!' : 'Meeting added cleanly!'
    );
    resetForm();
  };

  const handleEdit = (item: SharedMeetingItem) => {
    const kind = resolveEffectiveKind(item);
    setEditingId(item.id);
    setDraft({
      meetingKind: kind,
      title: item.title,
      cadence: item.cadence,
      scheduledDate: item.scheduledDate || '',
      scheduleLabel: item.scheduleLabel || '',
      meetingTime: item.meetingTime,
      meetingLink: item.meetingLink,
      meetingPasscode: item.meetingPasscode || '',
      meetingNote: item.meetingNote || '',
      allowCandidateBp:
        kind === 'VES' || item.audience === 'ALL' || item.audience === 'BP1' || item.audience === 'BP2',
      active: item.active,
    });
  };

  const handleToggleActive = async (item: SharedMeetingItem) => {
    const nextList = meetings.map((m) =>
      m.id === item.id ? { ...m, active: !m.active, updatedAt: new Date().toISOString() } : m
    );
    await persistMeetings(nextList, item.active ? 'Meeting paused' : 'Meeting activated');
  };

  const handleDelete = async (id: string) => {
    const nextList = meetings.filter((m) => m.id !== id);
    await persistMeetings(nextList, 'Meeting deleted');
  };

  const filtered = meetings.filter((m) =>
    kindFilter === 'ALL_VIEW' ? true : resolveEffectiveKind(m) === kindFilter
  );

  return (
    <div className="space-y-4">
      {/* Add / Edit Form */}
      <div className="bg-white rounded-2xl border border-indigo-200 p-5 space-y-4 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-black text-slate-900 flex items-center gap-2">
              <Video className="w-4 h-4 text-indigo-600" />
              <span>
                {editingId
                  ? 'Edit Shared Meeting'
                  : 'Add Sunday VES, FNH, or Occasional Meeting'}
              </span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Add Sunday <strong>VES</strong> once — it automatically shows to Launched Partners and can be linked as <strong>BP1</strong> or <strong>BP2</strong> to any candidate in 1 click. <strong>FNH</strong> and occasional meetings appear directly for Launched Partners.
            </p>
          </div>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-slate-100 text-slate-700 text-xs font-bold cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              <span>Cancel Edit</span>
            </button>
          )}
        </div>

        {/* Meeting Type Preset Pills */}
        <div className="flex flex-wrap gap-2">
          {(
            [
              ['VES', 'Sunday VES (Launched + BP1/BP2)', Users],
              ['FNH', 'FNH — Friday Night Hangout (Launched Only)', Rocket],
              ['OCCASIONAL', 'Occasional / Monthly Meeting', Sparkles],
            ] as const
          ).map(([kind, label, Icon]) => (
            <button
              key={kind}
              type="button"
              onClick={() => handleSelectKindPreset(kind)}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-black border transition-all cursor-pointer ${draft.meetingKind === kind
                  ? 'bg-indigo-600 text-white border-indigo-600 shadow-2xs'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{label}</span>
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div className="lg:col-span-2">
            <label className="text-[11px] font-bold text-slate-500 block mb-1">
              Meeting Name *
            </label>
            <input
              type="text"
              value={draft.title}
              onChange={(e) => setDraft({ ...draft, title: e.target.value })}
              placeholder={
                draft.meetingKind === 'OCCASIONAL'
                  ? 'e.g., Monthly Leadership Seminar / Special Workshop'
                  : 'e.g., Sunday VES'
              }
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 font-semibold"
            />
          </div>
          <div>
            <label className="text-[11px] font-bold text-slate-500 block mb-1">
              Recurrence / Frequency
            </label>
            <select
              value={draft.cadence}
              onChange={(e) => setDraft({ ...draft, cadence: e.target.value as MeetingCadence })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 font-bold"
            >
              <option value="WEEKLY">Weekly</option>
              <option value="MONTHLY">Monthly</option>
              <option value="ONE_TIME">One-Time / Special Date</option>
            </select>
          </div>
          <div>
            <label className="text-[11px] font-bold text-slate-500 block mb-1">
              Day Label (e.g. Every Sunday)
            </label>
            <input
              type="text"
              value={draft.scheduleLabel}
              onChange={(e) => setDraft({ ...draft, scheduleLabel: e.target.value })}
              placeholder="e.g., Every Sunday / 1st Saturday"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div>
            <label className="text-[11px] font-bold text-slate-500 block mb-1">
              Next / Specific Date (optional)
            </label>
            <input
              type="date"
              value={draft.scheduledDate}
              onChange={(e) => setDraft({ ...draft, scheduledDate: e.target.value })}
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50"
            />
          </div>
          <div>
            <label className="text-[11px] font-bold text-slate-500 block mb-1">Time *</label>
            <input
              type="text"
              value={draft.meetingTime}
              onChange={(e) => setDraft({ ...draft, meetingTime: e.target.value })}
              placeholder="e.g., 7:30 PM IST"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 font-semibold"
            />
          </div>
          <div>
            <label className="text-[11px] font-bold text-slate-500 block mb-1">
              Passcode (optional)
            </label>
            <input
              type="text"
              value={draft.meetingPasscode}
              onChange={(e) => setDraft({ ...draft, meetingPasscode: e.target.value })}
              placeholder="e.g., EG2026"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50"
            />
          </div>
          <div>
            <label className="text-[11px] font-bold text-slate-500 block mb-1">
              Note / Dress Code (optional)
            </label>
            <input
              type="text"
              value={draft.meetingNote}
              onChange={(e) => setDraft({ ...draft, meetingNote: e.target.value })}
              placeholder="e.g., Join 10m early in formals"
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs items-end">
          <div className="sm:col-span-2">
            <label className="text-[11px] font-bold text-slate-500 block mb-1">
              Zoom / Google Meet Join Link *
            </label>
            <input
              type="text"
              value={draft.meetingLink}
              onChange={(e) => setDraft({ ...draft, meetingLink: e.target.value })}
              placeholder="https://zoom.us/j/..."
              className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 font-mono"
            />
          </div>
          {draft.meetingKind === 'OCCASIONAL' && (
            <label className="inline-flex items-center gap-2 font-bold text-slate-700 pb-2 cursor-pointer">
              <input
                type="checkbox"
                checked={draft.allowCandidateBp}
                onChange={(e) => setDraft({ ...draft, allowCandidateBp: e.target.checked })}
              />
              <span>Also allow linking to BP1/BP2 candidates</span>
            </label>
          )}
        </div>

        <button
          type="button"
          disabled={saving}
          onClick={handleSave}
          className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-black cursor-pointer disabled:opacity-50"
        >
          {saving ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : editingId ? (
            <Save className="w-3.5 h-3.5" />
          ) : (
            <Plus className="w-3.5 h-3.5" />
          )}
          <span>{editingId ? 'Save Changes' : 'Save Shared Meeting'}</span>
        </button>
      </div>

      {/* Filter & List */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 shadow-2xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xs font-black text-slate-900">
            Saved Meetings &amp; VES Schedule ({filtered.length})
          </h3>
          <div className="flex flex-wrap gap-1.5 text-[11px] font-bold">
            {(
              [
                ['ALL_VIEW', 'All'],
                ['VES', 'Sunday VES'],
                ['FNH', 'FNH (Launched Only)'],
                ['OCCASIONAL', 'Occasional'],
              ] as const
            ).map(([k, lbl]) => (
              <button
                key={k}
                type="button"
                onClick={() => setKindFilter(k)}
                className={`px-3 py-1 rounded-xl cursor-pointer ${kindFilter === k
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
              >
                {lbl}
              </button>
            ))}
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-xl">
            No meetings added yet. Add your Sunday VES link, Friday Night Hangout (FNH), or upcoming occasional meetings above.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {filtered.map((m) => {
              const kind = resolveEffectiveKind(m);
              return (
                <div
                  key={m.id}
                  className={`p-4 rounded-2xl border space-y-2 transition-all ${m.active ? 'bg-slate-50 border-slate-200' : 'bg-slate-100/60 border-slate-200 opacity-60'
                    }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-black ${kind === 'VES'
                              ? 'bg-indigo-100 text-indigo-800'
                              : kind === 'FNH'
                                ? 'bg-teal-100 text-teal-800'
                                : 'bg-purple-100 text-purple-800'
                            }`}
                        >
                          {kind === 'VES' ? (
                            <Users className="w-3 h-3" />
                          ) : kind === 'FNH' ? (
                            <Rocket className="w-3 h-3" />
                          ) : (
                            <Sparkles className="w-3 h-3" />
                          )}
                          <span>{KIND_LABELS[kind]}</span>
                        </span>
                        <span className="px-2 py-0.5 rounded bg-white border border-slate-200 text-[10px] font-bold text-slate-700">
                          {CADENCE_LABELS[m.cadence]}
                        </span>
                      </div>
                      <h4 className="text-sm font-black text-slate-900 mt-1.5">{m.title}</h4>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleToggleActive(m)}
                        className={`px-2 py-1 rounded-lg text-[10px] font-bold cursor-pointer ${m.active ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-200 text-slate-600'
                          }`}
                      >
                        {m.active ? 'Active' : 'Paused'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleEdit(m)}
                        className="p-1.5 rounded-lg text-slate-500 hover:bg-white hover:text-slate-900 cursor-pointer"
                        title="Edit meeting"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(m.id)}
                        className="p-1.5 rounded-lg text-slate-400 hover:bg-rose-50 hover:text-rose-600 cursor-pointer"
                        title="Delete meeting"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-3 text-xs text-slate-700">
                    {m.scheduleLabel && (
                      <span className="inline-flex items-center gap-1 font-bold">
                        <Calendar className="w-3.5 h-3.5 text-indigo-600" />
                        <span>{m.scheduleLabel}</span>
                      </span>
                    )}
                    {m.scheduledDate && (
                      <span className="font-mono font-bold text-slate-800">{m.scheduledDate}</span>
                    )}
                    <span className="inline-flex items-center gap-1 font-bold">
                      <Clock className="w-3.5 h-3.5 text-teal-600" />
                      <span>{m.meetingTime}</span>
                    </span>
                    {m.meetingPasscode && (
                      <span className="px-2 py-0.5 rounded bg-white border border-slate-200 font-mono text-[11px]">
                        Pass: {m.meetingPasscode}
                      </span>
                    )}
                  </div>

                  {m.meetingNote && <p className="text-[11px] text-slate-600">{m.meetingNote}</p>}

                  <div className="pt-1 flex items-center justify-between gap-2">
                    <a
                      href={m.meetingLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] font-bold text-indigo-700 hover:underline truncate max-w-full"
                    >
                      <ExternalLink className="w-3 h-3 shrink-0" />
                      <span className="truncate">{m.meetingLink}</span>
                    </a>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
