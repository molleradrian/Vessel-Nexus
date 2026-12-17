import React, { useState, useEffect, useMemo } from 'react';
import {
  Check,
  ChevronDown,
  ChevronRight,
  Plus,
  RotateCcw,
  Trash2,
  Cloud,
  HardDrive,
  Compass
} from 'lucide-react';
import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch
} from 'firebase/firestore';
import { PROPOSED_ACTIONS } from '../constants';
import { ActionItem } from '../types';
import {
  BLUEPRINT_LIMITS,
  db,
  handleFirestoreError,
  OperationType,
  sanitizeId,
  sanitizeString
} from '../firebase';
import { useFirebase } from '../contexts/FirebaseContext';
import { LogEvent } from './SystemEventLog';

interface ActionMilestone {
  id: string;
  label: string;
}

const CANONICAL_MILESTONES: Record<string, ActionMilestone[]> = {
  'ACT-001': [
    { id: 'ACT-001-1', label: 'Replace CRT feed stub with Phonon Tax visualizer' },
    { id: 'ACT-001-2', label: 'Map local oscillator stream into Three.js viewport' },
    { id: 'ACT-001-3', label: 'Verify Sovereign Mirror interface calibration' }
  ],
  'ACT-002': [
    { id: 'ACT-002-1', label: 'Configure 1.618 kg Carbonized Silica payload profile' },
    { id: 'ACT-002-2', label: 'Validate Utopia Planitia ice-regolith density curve' },
    { id: 'ACT-002-3', label: 'Confirm 4.2m penetration depth entry corridor' }
  ],
  'ACT-003': [
    { id: 'ACT-003-1', label: 'Consolidate Delta Triode BOM and 10+ canon renders' },
    { id: 'ACT-003-2', label: 'Structure Axiom 1 hardware assembly sequence' },
    { id: 'ACT-003-3', label: 'Publish Academy Module 11 interactive guide' }
  ]
};

export interface CustomDay2Action {
  actionId: string;
  title: string;
  description: string;
  leverage: 'Critical' | 'High' | 'Essential';
  completed: boolean;
  createdAtMs: number;
}

interface Day2ActionChecklistProps {
  completedIds: string[];
  onSetCompletedIds: (ids: string[]) => void;
  onAddLog?: (type: LogEvent['type'], message: string, code?: string) => void;
  onOpenTrajectorySandbox?: () => void;
  onOpenSignIn?: () => void;
}

const LOCAL_CUSTOM_KEY = 'vessel-nexus-day2-custom-actions-v1';

type FilterMode = 'all' | 'remaining' | 'accomplished';

export const Day2ActionChecklist: React.FC<Day2ActionChecklistProps> = ({
  completedIds,
  onSetCompletedIds,
  onAddLog,
  onOpenTrajectorySandbox,
  onOpenSignIn
}) => {
  const { user, authReady } = useFirebase();
  const [filter, setFilter] = useState<FilterMode>('all');
  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({
    'ACT-001': true
  });
  const [isAdding, setIsAdding] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newLeverage, setNewLeverage] = useState<'Critical' | 'High' | 'Essential'>('High');
  const [formError, setFormError] = useState<string | null>(null);
  const [customActions, setCustomActions] = useState<CustomDay2Action[]>(() => {
    try {
      const raw = localStorage.getItem(LOCAL_CUSTOM_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  const isCloudSynced = Boolean(user && user.emailVerified);

  // Sync custom Day 2 actions with Firestore when authenticated & verified
  useEffect(() => {
    if (!authReady || !user || !user.emailVerified) {
      return;
    }

    const colPath = `users/${user.uid}/day2_custom_actions`;
    const q = query(
      collection(db, 'users', user.uid, 'day2_custom_actions'),
      where('userId', '==', user.uid),
      limit(50)
    );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const remoteItems: CustomDay2Action[] = snapshot.docs.map((d) => {
          const data = d.data();
          const createdTs = data.createdAt?.toMillis ? data.createdAt.toMillis() : Date.now();
          return {
            actionId: d.id,
            title: String(data.title || ''),
            description: String(data.description || ''),
            leverage: (['Critical', 'High', 'Essential'].includes(data.leverage)
              ? data.leverage
              : 'High') as CustomDay2Action['leverage'],
            completed: Boolean(data.completed),
            createdAtMs: createdTs
          };
        });
        remoteItems.sort((a, b) => a.createdAtMs - b.createdAtMs);
        setCustomActions(remoteItems);
        localStorage.setItem(LOCAL_CUSTOM_KEY, JSON.stringify(remoteItems));
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, colPath);
      }
    );

    return () => unsubscribe();
  }, [authReady, user]);

  const completedSet = useMemo(() => new Set(completedIds), [completedIds]);

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleToggleCanonical = (action: ActionItem) => {
    const isCurrentlyDone = completedSet.has(action.id);
    const milestones = CANONICAL_MILESTONES[action.id] || [];
    const nextSet = new Set(completedSet);

    if (isCurrentlyDone) {
      nextSet.delete(action.id);
      milestones.forEach((m) => nextSet.delete(m.id));
      onAddLog?.('action', `Reopened Day 2 action "${action.title}"`, action.id);
    } else {
      nextSet.add(action.id);
      milestones.forEach((m) => nextSet.add(m.id));
      onAddLog?.('action', `Accomplished Day 2 action "${action.title}"`, action.id);
    }

    onSetCompletedIds(Array.from(nextSet));
  };

  const handleToggleMilestone = (parentAction: ActionItem, milestone: ActionMilestone) => {
    const milestones = CANONICAL_MILESTONES[parentAction.id] || [];
    const nextSet = new Set(completedSet);
    const wasDone = nextSet.has(milestone.id);

    if (wasDone) {
      nextSet.delete(milestone.id);
      nextSet.delete(parentAction.id);
    } else {
      nextSet.add(milestone.id);
      const allDone = milestones.every((m) => nextSet.has(m.id));
      if (allDone) {
        nextSet.add(parentAction.id);
        onAddLog?.('action', `Accomplished all milestones for "${parentAction.title}"`, parentAction.id);
      } else {
        onAddLog?.('action', `Completed milestone: ${milestone.label}`, milestone.id);
      }
    }

    onSetCompletedIds(Array.from(nextSet));
  };

  const handleCreateCustomAction = async (e: React.FormEvent) => {
    e.preventDefault();
    const safeTitle = sanitizeString(newTitle, BLUEPRINT_LIMITS.ACTION_TITLE_MAX_LENGTH);
    const safeDesc = sanitizeString(newDesc, BLUEPRINT_LIMITS.ACTION_DESC_MAX_LENGTH);

    if (!safeTitle) {
      setFormError('Enter an action title.');
      return;
    }

    const actionId = sanitizeId(`CACT-${Date.now()}`, 'CACT');
    const newItem: CustomDay2Action = {
      actionId,
      title: safeTitle,
      description: safeDesc,
      leverage: newLeverage,
      completed: false,
      createdAtMs: Date.now()
    };

    const nextLocal = [...customActions, newItem];
    setCustomActions(nextLocal);
    localStorage.setItem(LOCAL_CUSTOM_KEY, JSON.stringify(nextLocal));

    setNewTitle('');
    setNewDesc('');
    setNewLeverage('High');
    setFormError(null);
    setIsAdding(false);
    onAddLog?.('action', `Added Day 2 checklist item "${safeTitle}"`, actionId);

    if (user && user.emailVerified) {
      const docPath = `users/${user.uid}/day2_custom_actions/${actionId}`;
      try {
        await setDoc(doc(db, 'users', user.uid, 'day2_custom_actions', actionId), {
          userId: user.uid,
          actionId,
          title: safeTitle,
          description: safeDesc,
          leverage: newLeverage,
          completed: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.CREATE, docPath);
      }
    }
  };

  const handleToggleCustomAction = async (item: CustomDay2Action) => {
    const nextCompleted = !item.completed;
    const nextLocal = customActions.map((c) =>
      c.actionId === item.actionId ? { ...c, completed: nextCompleted } : c
    );
    setCustomActions(nextLocal);
    localStorage.setItem(LOCAL_CUSTOM_KEY, JSON.stringify(nextLocal));

    onAddLog?.(
      'action',
      `${nextCompleted ? 'Accomplished' : 'Reopened'} Day 2 action "${item.title}"`,
      item.actionId
    );

    if (user && user.emailVerified) {
      const docPath = `users/${user.uid}/day2_custom_actions/${item.actionId}`;
      try {
        await updateDoc(doc(db, 'users', user.uid, 'day2_custom_actions', item.actionId), {
          completed: nextCompleted,
          updatedAt: serverTimestamp()
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, docPath);
      }
    }
  };

  const handleDeleteCustomAction = async (item: CustomDay2Action) => {
    const nextLocal = customActions.filter((c) => c.actionId !== item.actionId);
    setCustomActions(nextLocal);
    localStorage.setItem(LOCAL_CUSTOM_KEY, JSON.stringify(nextLocal));
    onAddLog?.('action', `Removed Day 2 action "${item.title}"`, item.actionId);

    if (user && user.emailVerified) {
      const docPath = `users/${user.uid}/day2_custom_actions/${item.actionId}`;
      try {
        await deleteDoc(doc(db, 'users', user.uid, 'day2_custom_actions', item.actionId));
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, docPath);
      }
    }
  };

  const handleResetChecklist = () => {
    onSetCompletedIds([]);
    if (customActions.some((c) => c.completed)) {
      const toReset = customActions.filter((c) => c.completed);
      const resetCustom = customActions.map((c) => ({ ...c, completed: false }));
      setCustomActions(resetCustom);
      localStorage.setItem(LOCAL_CUSTOM_KEY, JSON.stringify(resetCustom));
      if (user && user.emailVerified && toReset.length > 0) {
        const batch = writeBatch(db);
        const colPath = `users/${user.uid}/day2_custom_actions`;
        toReset.forEach((c) => {
          batch.update(doc(db, 'users', user.uid, 'day2_custom_actions', c.actionId), {
            completed: false,
            updatedAt: serverTimestamp()
          });
        });
        batch.commit().catch((error) => {
          handleFirestoreError(error, OperationType.WRITE, colPath);
        });
      }
    }
    onAddLog?.('action', 'Reset Day 2 action checklist progress', 'DAY2_RESET');
  };

  // Aggregate counts
  const canonicalTotal = PROPOSED_ACTIONS.length;
  const canonicalDone = PROPOSED_ACTIONS.filter((a) => completedSet.has(a.id)).length;
  const customTotal = customActions.length;
  const customDone = customActions.filter((c) => c.completed).length;

  const totalActions = canonicalTotal + customTotal;
  const accomplishedActions = canonicalDone + customDone;
  const percentComplete = totalActions > 0 ? Math.round((accomplishedActions / totalActions) * 100) : 0;

  const filteredCanonical = PROPOSED_ACTIONS.filter((action) => {
    const isDone = completedSet.has(action.id);
    if (filter === 'remaining') return !isDone;
    if (filter === 'accomplished') return isDone;
    return true;
  });

  const filteredCustom = customActions.filter((item) => {
    if (filter === 'remaining') return !item.completed;
    if (filter === 'accomplished') return item.completed;
    return true;
  });

  const getLeverageColor = (leverage: string) => {
    switch (leverage) {
      case 'Critical':
        return 'text-[#34d399]';
      case 'High':
        return 'text-[#d99b38]';
      case 'Essential':
        return 'text-sky-400';
      default:
        return 'text-slate-400';
    }
  };

  return (
    <div
      id="day2-action-checklist"
      className="nexus-dashboard rounded-xl p-5 sm:p-6 space-y-5"
    >
      {/* Checklist Header & Progress Summary */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-[#1e293b]">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-mono text-slate-400">
            <span className="text-slate-100 font-semibold text-sm font-sans tracking-tight">
              Execution Checklist
            </span>
            <span className="text-slate-600" aria-hidden="true">·</span>
            <span className="text-[#34d399] font-semibold tabular-nums">
              {accomplishedActions} of {totalActions} accomplished
            </span>
            <span className="text-slate-600" aria-hidden="true">·</span>
            <span className="tabular-nums">{percentComplete}%</span>
            <span className="text-slate-600" aria-hidden="true">·</span>
            {isCloudSynced ? (
              <span className="inline-flex items-center gap-1.5 text-slate-400">
                <Cloud className="w-3.5 h-3.5 text-[#10b981]" />
                <span>Synced to account</span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-slate-400">
                <HardDrive className="w-3.5 h-3.5 text-slate-500" />
                <span>Saved locally</span>
                {onOpenSignIn && (
                  <>
                    <span className="text-slate-600" aria-hidden="true">·</span>
                    <button
                      type="button"
                      onClick={onOpenSignIn}
                      className="text-[#34d399] hover:underline cursor-pointer"
                    >
                      Sign in to sync
                    </button>
                  </>
                )}
              </span>
            )}
          </div>

          {/* Smooth Progress Bar */}
          <div
            className="w-full max-w-md h-1.5 bg-[#1e293b] rounded-full overflow-hidden mt-2"
            role="progressbar"
            aria-valuenow={percentComplete}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Day 2 high-leverage actions completion"
          >
            <div
              className="h-full bg-[#10b981] transition-all duration-300 ease-out"
              style={{ width: `${percentComplete}%` }}
            />
          </div>
        </div>

        {/* Filter Segmented Control + Actions */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1 p-1 bg-[#090a0f] border border-[#1e293b] rounded-lg">
            {([
              { id: 'all', label: `All (${totalActions})` },
              { id: 'remaining', label: `Remaining (${totalActions - accomplishedActions})` },
              { id: 'accomplished', label: `Accomplished (${accomplishedActions})` }
            ] as const).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`px-3 py-1.5 text-xs font-mono rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  filter === tab.id
                    ? 'bg-[#10b981]/15 text-[#34d399] font-semibold'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setIsAdding((prev) => !prev)}
            className="px-3.5 py-2 text-xs font-medium rounded-lg border border-[#1e293b] bg-[#0d131a] hover:border-[#10b981]/60 text-slate-200 hover:text-white transition-colors inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 text-[#10b981]" />
            <span>Add action</span>
          </button>

          {accomplishedActions > 0 && (
            <button
              type="button"
              onClick={handleResetChecklist}
              className="px-3.5 py-2 text-xs font-medium rounded-lg border border-[#1e293b] bg-[#0d131a] hover:border-slate-600 text-slate-400 hover:text-slate-200 transition-colors inline-flex items-center gap-1.5 cursor-pointer"
              title="Reset completed checklist items"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
          )}
        </div>
      </div>

      {/* Inline Add Custom Action Form */}
      {isAdding && (
        <form
          onSubmit={handleCreateCustomAction}
          className="slate-panel rounded-lg p-4 space-y-3"
        >
          <div className="flex items-center justify-between">
            <h4 className="text-sm font-semibold text-slate-100">New Day 2 High-Leverage Action</h4>
            <span className="text-xs font-mono text-slate-500">Custom Operator Task</span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <div className="md:col-span-3">
              <label htmlFor="new-day2-title" className="sr-only">
                Action title
              </label>
              <input
                id="new-day2-title"
                type="text"
                value={newTitle}
                onChange={(e) => {
                  setNewTitle(e.target.value);
                  if (formError) setFormError(null);
                }}
                maxLength={BLUEPRINT_LIMITS.ACTION_TITLE_MAX_LENGTH}
                placeholder="Action title (e.g., Calibrate Delta Triode oscillator baseline)"
                className="w-full bg-[#090a0f] border border-[#1e293b] focus:border-[#10b981] rounded-lg px-3.5 py-2 text-sm text-slate-100 placeholder-slate-500 outline-none"
              />
            </div>

            <div>
              <label htmlFor="new-day2-leverage" className="sr-only">
                Leverage tier
              </label>
              <select
                id="new-day2-leverage"
                value={newLeverage}
                onChange={(e) =>
                  setNewLeverage(e.target.value as 'Critical' | 'High' | 'Essential')
                }
                className="w-full bg-[#090a0f] border border-[#1e293b] focus:border-[#10b981] rounded-lg px-3 py-2 text-sm text-slate-200 font-mono outline-none cursor-pointer"
              >
                <option value="Critical">Critical Leverage</option>
                <option value="High">High Leverage</option>
                <option value="Essential">Essential Leverage</option>
              </select>
            </div>
          </div>

          <div>
            <label htmlFor="new-day2-desc" className="sr-only">
              Optional notes
            </label>
            <input
              id="new-day2-desc"
              type="text"
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              maxLength={BLUEPRINT_LIMITS.ACTION_DESC_MAX_LENGTH}
              placeholder="Optional verification notes or expected outcome"
              className="w-full bg-[#090a0f] border border-[#1e293b] focus:border-[#10b981] rounded-lg px-3.5 py-2 text-xs text-slate-300 placeholder-slate-500 outline-none"
            />
          </div>

          {formError && (
            <p className="text-xs text-rose-400 font-mono">{formError}</p>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                setIsAdding(false);
                setFormError(null);
              }}
              className="px-4 py-2 text-xs font-medium rounded-lg text-slate-400 hover:text-slate-200 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold rounded-lg bg-[#10b981] hover:bg-[#34d399] text-[#090a0f] transition-colors cursor-pointer"
            >
              Save action
            </button>
          </div>
        </form>
      )}

      {/* Checklist Rows */}
      <div className="divide-y divide-[#1e293b]">
        {filteredCanonical.map((action) => {
          const isDone = completedSet.has(action.id);
          const milestones = CANONICAL_MILESTONES[action.id] || [];
          const doneMilestones = milestones.filter((m) => completedSet.has(m.id)).length;
          const isExpanded = Boolean(expandedIds[action.id]);

          return (
            <div key={action.id} className="py-4 first:pt-1 last:pb-1">
              <div className="flex items-start gap-3">
                {/* 44px touch-target checkbox */}
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={isDone}
                  aria-label={`Mark ${action.title} as ${isDone ? 'pending' : 'accomplished'}`}
                  onClick={() => handleToggleCanonical(action)}
                  className="w-10 h-10 -ml-1.5 flex items-center justify-center rounded-lg hover:bg-slate-800/40 transition-colors shrink-0 cursor-pointer"
                >
                  <span
                    className={`w-5 h-5 rounded flex items-center justify-center border transition-colors ${
                      isDone
                        ? 'bg-[#10b981] border-[#10b981] text-[#090a0f]'
                        : 'bg-[#090a0f] border-slate-600 hover:border-[#10b981]'
                    }`}
                  >
                    {isDone && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                  </span>
                </button>

                <div className="flex-1 min-w-0">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-mono mb-0.5">
                        <span className={`font-semibold ${getLeverageColor(action.leverage)}`}>
                          {action.leverage} Leverage
                        </span>
                        <span className="text-slate-600" aria-hidden="true">·</span>
                        <span className="text-slate-400">{action.id}</span>
                        <span className="text-slate-600" aria-hidden="true">·</span>
                        <span className={isDone ? 'text-[#34d399]' : 'text-slate-400'}>
                          {isDone ? 'Accomplished' : `${doneMilestones}/${milestones.length} steps`}
                        </span>
                      </div>

                      <h4
                        className={`text-sm sm:text-base font-semibold transition-colors ${
                          isDone ? 'line-through text-slate-500' : 'text-slate-100'
                        }`}
                      >
                        {action.title}
                      </h4>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {action.id === 'ACT-002' && onOpenTrajectorySandbox && (
                        <button
                          type="button"
                          onClick={onOpenTrajectorySandbox}
                          className="px-3 py-1.5 text-xs font-mono rounded-lg border border-[#1e293b] hover:border-[#10b981]/50 text-slate-300 hover:text-[#34d399] transition-colors inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Compass className="w-3.5 h-3.5" />
                          <span>Open Simulator</span>
                        </button>
                      )}

                      {milestones.length > 0 && (
                        <button
                          type="button"
                          onClick={() => toggleExpand(action.id)}
                          aria-expanded={isExpanded}
                          className="px-3 py-1.5 text-xs font-mono rounded-lg text-slate-400 hover:text-slate-200 hover:bg-slate-800/40 transition-colors inline-flex items-center gap-1 cursor-pointer"
                        >
                          {isExpanded ? (
                            <>
                              <ChevronDown className="w-3.5 h-3.5" />
                              <span>Hide steps</span>
                            </>
                          ) : (
                            <>
                              <ChevronRight className="w-3.5 h-3.5" />
                              <span>Steps ({doneMilestones}/{milestones.length})</span>
                            </>
                          )}
                        </button>
                      )}
                    </div>
                  </div>

                  <p className={`text-xs mt-1 leading-relaxed ${isDone ? 'text-slate-500' : 'text-slate-400'}`}>
                    {action.description}
                  </p>

                  {/* Sub-step Tactical Milestones */}
                  {isExpanded && milestones.length > 0 && (
                    <div className="mt-3 pl-1 space-y-1.5">
                      {milestones.map((m) => {
                        const mDone = completedSet.has(m.id);
                        return (
                          <button
                            key={m.id}
                            type="button"
                            role="checkbox"
                            aria-checked={mDone}
                            onClick={() => handleToggleMilestone(action, m)}
                            className="w-full text-left flex items-center gap-2.5 py-1.5 px-2 rounded-md hover:bg-slate-800/30 transition-colors cursor-pointer group"
                          >
                            <span
                              className={`w-4 h-4 rounded flex items-center justify-center border shrink-0 transition-colors ${
                                mDone
                                  ? 'bg-[#10b981]/90 border-[#10b981] text-[#090a0f]'
                                  : 'bg-[#090a0f] border-slate-600 group-hover:border-[#10b981]'
                              }`}
                            >
                              {mDone && <Check className="w-3 h-3 stroke-[3]" />}
                            </span>
                            <span
                              className={`text-xs transition-colors ${
                                mDone ? 'line-through text-slate-500' : 'text-slate-300'
                              }`}
                            >
                              {m.label}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })}

        {/* Custom Operator Actions */}
        {filteredCustom.map((item) => (
          <div key={item.actionId} className="py-4 first:pt-1 last:pb-1">
            <div className="flex items-start gap-3">
              <button
                type="button"
                role="checkbox"
                aria-checked={item.completed}
                aria-label={`Mark ${item.title} as ${item.completed ? 'pending' : 'accomplished'}`}
                onClick={() => handleToggleCustomAction(item)}
                className="w-10 h-10 -ml-1.5 flex items-center justify-center rounded-lg hover:bg-slate-800/40 transition-colors shrink-0 cursor-pointer"
              >
                <span
                  className={`w-5 h-5 rounded flex items-center justify-center border transition-colors ${
                    item.completed
                      ? 'bg-[#10b981] border-[#10b981] text-[#090a0f]'
                      : 'bg-[#090a0f] border-slate-600 hover:border-[#10b981]'
                  }`}
                >
                  {item.completed && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                </span>
              </button>

              <div className="flex-1 min-w-0">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-mono mb-0.5">
                      <span className={`font-semibold ${getLeverageColor(item.leverage)}`}>
                        {item.leverage} Leverage
                      </span>
                      <span className="text-slate-600" aria-hidden="true">·</span>
                      <span className="text-slate-400">Operator Task</span>
                      <span className="text-slate-600" aria-hidden="true">·</span>
                      <span className={item.completed ? 'text-[#34d399]' : 'text-slate-400'}>
                        {item.completed ? 'Accomplished' : 'Pending'}
                      </span>
                    </div>

                    <h4
                      className={`text-sm sm:text-base font-semibold ${
                        item.completed ? 'line-through text-slate-500' : 'text-slate-100'
                      }`}
                    >
                      {item.title}
                    </h4>

                    {item.description && (
                      <p className={`text-xs mt-1 leading-relaxed ${item.completed ? 'text-slate-500' : 'text-slate-400'}`}>
                        {item.description}
                      </p>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => handleDeleteCustomAction(item)}
                    aria-label={`Delete ${item.title}`}
                    className="p-2 rounded-lg text-slate-500 hover:text-rose-400 hover:bg-slate-800/40 transition-colors cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        ))}

        {/* Empty filter state */}
        {filteredCanonical.length === 0 && filteredCustom.length === 0 && (
          <div className="py-8 text-center text-xs font-mono text-slate-500">
            {filter === 'remaining'
              ? 'All Day 2 high-leverage actions have been accomplished.'
              : 'No Day 2 actions accomplished yet. Check off an item above to log progress.'}
          </div>
        )}
      </div>
    </div>
  );
};

export default Day2ActionChecklist;
