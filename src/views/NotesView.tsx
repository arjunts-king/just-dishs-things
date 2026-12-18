import React, { useId, useMemo, useState } from 'react';
import { Edit3, Pin, PinOff, Plus, Search, Tag, Trash2, X } from 'lucide-react';
import { usePlanner } from '../store/PlannerContext';
import type { NoteItem } from '../types/planner';
import { GlassCard } from '../components/ui/GlassCard';
import { Modal } from '../components/ui/Modal';
import { PillButton } from '../components/ui/PillButton';
import { DotMatrixNumber } from '../components/ui/DotMatrixNumber';

export const NotesView: React.FC = () => {
  const { state, actions } = usePlanner();
  const headingId = useId();
  const searchInputId = useId();
  const titleInputId = useId();
  const bodyInputId = useId();
  const tagsInputId = useId();

  const [query, setQuery] = useState('');
  const [activeTag, setActiveTag] = useState<string>('all');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingNote, setEditingNote] = useState<NoteItem | null>(null);
  const [draftTitle, setDraftTitle] = useState('');
  const [draftBody, setDraftBody] = useState('');
  const [draftTags, setDraftTags] = useState('');
  const [draftPinned, setDraftPinned] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const allTags = useMemo(() => {
    const set = new Set<string>();
    for (const note of state.notes) {
      for (const tag of note.tags) {
        const trimmed = tag.trim();
        if (trimmed) set.add(trimmed);
      }
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [state.notes]);

  const filteredNotes = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...state.notes]
      .filter((note) => {
        if (activeTag !== 'all' && !note.tags.includes(activeTag)) {
          return false;
        }
        if (!q) return true;
        return (
          note.title.toLowerCase().includes(q) ||
          note.body.toLowerCase().includes(q) ||
          note.tags.some((t) => t.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        return b.updatedAt.localeCompare(a.updatedAt);
      });
  }, [state.notes, query, activeTag]);

  const pinnedCount = useMemo(
    () => state.notes.filter((n) => n.pinned).length,
    [state.notes]
  );

  const openAddModal = () => {
    setEditingNote(null);
    setDraftTitle('');
    setDraftBody('');
    setDraftTags('');
    setDraftPinned(false);
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (note: NoteItem) => {
    setEditingNote(note);
    setDraftTitle(note.title);
    setDraftBody(note.body);
    setDraftTags(note.tags.join(', '));
    setDraftPinned(note.pinned);
    setFormError(null);
    setModalOpen(true);
  };

  const handleSaveNote = (e: React.FormEvent) => {
    e.preventDefault();
    const title = draftTitle.trim();
    const body = draftBody.trim();
    if (!title) {
      setFormError('Please enter a note title.');
      return;
    }
    const tags = draftTags
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean);

    if (editingNote) {
      actions.updateNote(editingNote.id, {
        title,
        body,
        tags,
        pinned: draftPinned,
      });
      setStatusMessage('Note updated.');
    } else {
      actions.addNote({
        title,
        body,
        tags,
        pinned: draftPinned,
      });
      setStatusMessage('Note added.');
    }
    setModalOpen(false);
  };

  const handleDeleteNote = (note: NoteItem) => {
    actions.deleteNote(note.id);
    setStatusMessage('Note deleted.');
  };

  return (
    <div className="space-y-5 sm:space-y-6 pb-8">
      <GlassCard
        as="section"
        variant="elevated"
        aria-labelledby={headingId}
        className="space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-extrabold uppercase tracking-[0.2em] text-[#FCE7F3]">
              Just Dish&apos;s Things · Journal &amp; Ideas
            </p>
            <h1
              id={headingId}
              className="font-[var(--font-display)] text-2xl sm:text-3xl font-extrabold text-white tracking-tight mt-0.5"
            >
              Notes
            </h1>
          </div>

          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2 rounded-2xl bg-white/10 border border-white/20 px-3.5 py-2">
              <DotMatrixNumber value={state.notes.length} size="sm" ariaLabel="Total notes" />
              <div className="text-[11px] font-bold text-white/90 leading-tight">
                <div>Notes</div>
                <div className="text-[#FCE7F3]">{pinnedCount} pinned</div>
              </div>
            </div>

            <PillButton
              variant="solid-white"
              size="md"
              onClick={openAddModal}
              icon={<Plus className="w-4 h-4" aria-hidden="true" />}
            >
              New Note
            </PillButton>
          </div>
        </div>

        {/* Search & Tag Filter */}
        <div className="flex flex-col sm:flex-row gap-3">
          <div className="relative flex-1">
            <Search
              className="w-4 h-4 text-white/80 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <label htmlFor={searchInputId} className="sr-only">
              Search notes
            </label>
            <input
              id={searchInputId}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search notes by title, content, or tag..."
              className="w-full min-h-[44px] rounded-full bg-white/12 border border-white/25 pl-10 pr-10 py-2 text-sm font-semibold text-white placeholder:text-white/65"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Clear search"
                className="absolute right-3 top-1/2 -translate-y-1/2 text-white/80 hover:text-white p-1 rounded-full cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>

        {allTags.length > 0 && (
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter by tag">
            <PillButton
              variant={activeTag === 'all' ? 'solid-white' : 'glass'}
              size="sm"
              aria-pressed={activeTag === 'all'}
              onClick={() => setActiveTag('all')}
            >
              All
            </PillButton>
            {allTags.map((tag) => (
              <PillButton
                key={tag}
                variant={activeTag === tag ? 'solid-white' : 'glass'}
                size="sm"
                aria-pressed={activeTag === tag}
                onClick={() => setActiveTag(tag)}
                icon={<Tag className="w-3 h-3" aria-hidden="true" />}
              >
                {tag}
              </PillButton>
            ))}
          </div>
        )}

        {statusMessage && (
          <p role="status" className="text-xs font-bold text-[#FCE7F3]">
            {statusMessage}
          </p>
        )}
      </GlassCard>

      {/* Notes Grid */}
      {filteredNotes.length === 0 ? (
        <GlassCard className="text-center py-10 space-y-3">
          <p className="text-base font-extrabold text-white">
            {state.notes.length === 0
              ? 'No notes yet'
              : 'No notes match your search'}
          </p>
          <p className="text-xs font-semibold text-white/80">
            {state.notes.length === 0
              ? 'Capture your 2027 reflections, ideas, and reminders.'
              : 'Try a different keyword or clear the active tag filter.'}
          </p>
          <div className="flex justify-center gap-2 pt-1">
            {query || activeTag !== 'all' ? (
              <PillButton
                variant="glass"
                size="sm"
                onClick={() => {
                  setQuery('');
                  setActiveTag('all');
                }}
              >
                Clear Filters
              </PillButton>
            ) : null}
            <PillButton
              variant="solid-white"
              size="sm"
              onClick={openAddModal}
              icon={<Plus className="w-4 h-4" aria-hidden="true" />}
            >
              Add Note
            </PillButton>
          </div>
        </GlassCard>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredNotes.map((note, idx) => (
            <GlassCard
              key={note.id}
              as="article"
              delay={Math.min(idx * 0.04, 0.2)}
              className="flex flex-col justify-between gap-3 min-w-0"
            >
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <h2 className="font-[var(--font-display)] text-lg font-extrabold text-white break-words min-w-0">
                    {note.title}
                  </h2>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => actions.togglePinNote(note.id)}
                      aria-pressed={note.pinned}
                      aria-label={note.pinned ? `Unpin ${note.title}` : `Pin ${note.title}`}
                      className={`min-h-[36px] min-w-[36px] rounded-full flex items-center justify-center border transition-colors cursor-pointer ${
                        note.pinned
                          ? 'bg-white text-[#5A0E31] border-white'
                          : 'bg-white/10 text-white border-white/20 hover:bg-white/20'
                      }`}
                    >
                      {note.pinned ? (
                        <PinOff className="w-3.5 h-3.5" aria-hidden="true" />
                      ) : (
                        <Pin className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => openEditModal(note)}
                      aria-label={`Edit ${note.title}`}
                      className="min-h-[36px] min-w-[36px] rounded-full bg-white/10 text-white border border-white/20 hover:bg-white/20 flex items-center justify-center cursor-pointer"
                    >
                      <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteNote(note)}
                      aria-label={`Delete ${note.title}`}
                      className="min-h-[36px] min-w-[36px] rounded-full bg-white/10 text-white border border-white/20 hover:bg-rose-500/80 flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                {note.pinned && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-white/15 border border-white/25 px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-[#FCE7F3]">
                    <Pin className="w-2.5 h-2.5" aria-hidden="true" />
                    Pinned
                  </span>
                )}

                <p className="text-sm font-medium text-white/90 whitespace-pre-line break-words leading-relaxed">
                  {note.body || 'No content'}
                </p>
              </div>

              <div className="pt-2 border-t border-white/15 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-1.5">
                  {note.tags.map((tag) => (
                    <span
                      key={tag}
                      className="rounded-full bg-white/12 border border-white/20 px-2.5 py-0.5 text-[11px] font-bold text-white"
                    >
                      #{tag}
                    </span>
                  ))}
                </div>
                <span className="text-[11px] font-semibold text-white/70">
                  {new Date(note.updatedAt).toLocaleDateString()}
                </span>
              </div>
            </GlassCard>
          ))}
        </div>
      )}

      {/* Add / Edit Note Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingNote ? 'Edit Note' : 'New Note'}
        subtitle="Capture ideas, reflections, and 2027 plans"
      >
        <form noValidate onSubmit={handleSaveNote} className="space-y-4">
          <div>
            <label
              htmlFor={titleInputId}
              className="block text-xs font-bold uppercase tracking-wider text-white/90 mb-1.5"
            >
              Title
            </label>
            <input
              id={titleInputId}
              type="text"
              value={draftTitle}
              onChange={(e) => setDraftTitle(e.target.value)}
              placeholder="e.g., 2027 Morning Routine"
              className="w-full min-h-[44px] rounded-xl bg-white/12 border border-white/25 px-3.5 py-2 text-sm font-bold text-white placeholder:text-white/60"
            />
          </div>

          <div>
            <label
              htmlFor={bodyInputId}
              className="block text-xs font-bold uppercase tracking-wider text-white/90 mb-1.5"
            >
              Body
            </label>
            <textarea
              id={bodyInputId}
              rows={4}
              value={draftBody}
              onChange={(e) => setDraftBody(e.target.value)}
              placeholder="Write your note here..."
              className="w-full rounded-xl bg-white/12 border border-white/25 px-3.5 py-2.5 text-sm font-semibold text-white placeholder:text-white/60"
            />
          </div>

          <div>
            <label
              htmlFor={tagsInputId}
              className="block text-xs font-bold uppercase tracking-wider text-white/90 mb-1.5"
            >
              Tags (comma separated)
            </label>
            <input
              id={tagsInputId}
              type="text"
              value={draftTags}
              onChange={(e) => setDraftTags(e.target.value)}
              placeholder="e.g., 2027, wellness, ideas"
              className="w-full min-h-[44px] rounded-xl bg-white/12 border border-white/25 px-3.5 py-2 text-sm font-bold text-white placeholder:text-white/60"
            />
          </div>

          <label className="flex items-center gap-2.5 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={draftPinned}
              onChange={(e) => setDraftPinned(e.target.checked)}
              className="w-4 h-4 accent-pink-300"
            />
            <span className="text-sm font-bold text-white">Pin note to top</span>
          </label>

          {formError && (
            <p role="alert" className="text-xs font-bold text-rose-200">
              {formError}
            </p>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <PillButton
              variant="glass"
              size="md"
              onClick={() => setModalOpen(false)}
            >
              Cancel
            </PillButton>
            <PillButton type="submit" variant="solid-white" size="md">
              {editingNote ? 'Save Changes' : 'Save Note'}
            </PillButton>
          </div>
        </form>
      </Modal>
    </div>
  );
};
