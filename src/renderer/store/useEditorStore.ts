import { create } from 'zustand';
import type {
  AspectRatio,
  AssetLibrary,
  AudioTrackItem,
  ExportFps,
  Segment,
  SidebarTab,
  StageItem,
  TransitionDef,
  VidCastProject
} from '../types';
import { createDefaultProject } from '../services/projectIO';
import { getTotalProjectDuration } from '../engine/timeline/sequencer';
import { createId } from '../utils/id';

const MAX_HISTORY = 50;

function cloneProject(project: VidCastProject): VidCastProject {
  return JSON.parse(JSON.stringify(project)) as VidCastProject;
}

export interface EditorState {
  project: VidCastProject;
  projectPath: string | null;
  isDirty: boolean;
  historyPast: VidCastProject[];
  historyFuture: VidCastProject[];

  library: AssetLibrary | null;
  libraryError: string | null;

  activeTab: SidebarTab;
  selectedSegmentId: string;
  selectedItemId: string | null;
  clipboardItem: StageItem | null;

  isPlaying: boolean;
  playheadTime: number;
  timelineZoom: number; // px per second
  snapEnabled: boolean;

  favorites: string[];
  recentProjects: string[];
  statusMessage: string;

  // Actions
  setLibrary: (library: AssetLibrary) => void;
  setLibraryError: (err: string | null) => void;
  setActiveTab: (tab: SidebarTab) => void;
  setSelectedSegment: (id: string) => void;
  setSelectedItem: (id: string | null) => void;
  setIsPlaying: (playing: boolean) => void;
  setPlayheadTime: (time: number) => void;
  setTimelineZoom: (zoom: number) => void;
  setSnapEnabled: (enabled: boolean) => void;
  toggleFavorite: (assetId: string) => void;
  setStatusMessage: (msg: string) => void;
  setRecentProjects: (paths: string[]) => void;

  // Project IO
  newProject: () => void;
  loadProject: (project: VidCastProject, path: string | null) => void;
  markSaved: (path: string) => void;
  setProjectMeta: (patch: { name?: string; aspectRatio?: AspectRatio; fps?: ExportFps }) => void;

  // History
  undo: () => void;
  redo: () => void;

  // Segments
  addSegment: () => void;
  duplicateSegment: (segmentId: string) => void;
  deleteSegment: (segmentId: string) => void;
  reorderSegments: (fromIndex: number, toIndex: number) => void;
  updateSegment: (segmentId: string, patch: Partial<Segment>) => void;
  setSegmentTransition: (
    segmentId: string,
    type: TransitionDef['effect'],
    duration: number
  ) => void;

  // Items
  addItem: (item: StageItem) => void;
  updateItem: (itemId: string, patch: Partial<StageItem>) => void;
  deleteItem: (itemId: string) => void;
  duplicateItem: (itemId: string) => void;
  copyItem: (itemId: string) => void;
  pasteItem: () => void;

  // Audio
  addAudioTrack: (track: AudioTrackItem) => void;
  removeAudioTrack: (trackId: string) => void;
}

const initialProject = createDefaultProject();

function commitMutation(
  state: EditorState,
  mutator: (draft: VidCastProject) => void
): Partial<EditorState> {
  const past = [...state.historyPast.slice(-(MAX_HISTORY - 1)), cloneProject(state.project)];
  const next = cloneProject(state.project);
  mutator(next);
  return {
    project: next,
    historyPast: past,
    historyFuture: [],
    isDirty: true
  };
}

export const useEditorStore = create<EditorState>((set) => ({
  project: initialProject,
  projectPath: null,
  isDirty: false,
  historyPast: [],
  historyFuture: [],

  library: null,
  libraryError: null,

  activeTab: 'characters',
  selectedSegmentId: initialProject.segments[0]!.id,
  selectedItemId: initialProject.segments[0]!.items[0]?.id ?? null,
  clipboardItem: null,

  isPlaying: false,
  playheadTime: 0,
  timelineZoom: 80,
  snapEnabled: true,

  favorites: [],
  recentProjects: [],
  statusMessage: 'Ready',

  setLibrary: (library) => set({ library, libraryError: null }),
  setLibraryError: (err) => set({ libraryError: err }),
  setActiveTab: (activeTab) => set({ activeTab }),
  setSelectedSegment: (selectedSegmentId) => set({ selectedSegmentId, selectedItemId: null }),
  setSelectedItem: (selectedItemId) => set({ selectedItemId }),
  setIsPlaying: (isPlaying) => set({ isPlaying }),
  setPlayheadTime: (time) =>
    set((state) => {
      const total = getTotalProjectDuration(state.project.segments);
      return { playheadTime: Math.max(0, Math.min(total, time)) };
    }),
  setTimelineZoom: (zoom) => set({ timelineZoom: Math.max(30, Math.min(240, zoom)) }),
  setSnapEnabled: (snapEnabled) => set({ snapEnabled }),
  toggleFavorite: (assetId) =>
    set((state) => ({
      favorites: state.favorites.includes(assetId)
        ? state.favorites.filter((id) => id !== assetId)
        : [...state.favorites, assetId]
    })),
  setStatusMessage: (statusMessage) => set({ statusMessage }),
  setRecentProjects: (recentProjects) => set({ recentProjects }),

  newProject: () => {
    const fresh = createDefaultProject();
    set({
      project: fresh,
      projectPath: null,
      isDirty: false,
      historyPast: [],
      historyFuture: [],
      selectedSegmentId: fresh.segments[0]!.id,
      selectedItemId: fresh.segments[0]!.items[0]?.id ?? null,
      playheadTime: 0,
      isPlaying: false,
      statusMessage: 'New project created'
    });
  },

  loadProject: (project, path) =>
    set({
      project,
      projectPath: path,
      isDirty: false,
      historyPast: [],
      historyFuture: [],
      selectedSegmentId: project.segments[0]?.id ?? '',
      selectedItemId: null,
      playheadTime: 0,
      isPlaying: false,
      statusMessage: path ? `Opened ${path}` : 'Project loaded'
    }),

  markSaved: (path) =>
    set({ projectPath: path, isDirty: false, statusMessage: `Saved to ${path}` }),

  setProjectMeta: (patch) =>
    set((state) =>
      commitMutation(state, (draft) => {
        if (patch.name !== undefined) draft.name = patch.name;
        if (patch.aspectRatio !== undefined) draft.aspectRatio = patch.aspectRatio;
        if (patch.fps !== undefined) draft.fps = patch.fps;
      })
    ),

  undo: () =>
    set((state) => {
      if (state.historyPast.length === 0) return state;
      const previous = state.historyPast[state.historyPast.length - 1]!;
      return {
        project: previous,
        historyPast: state.historyPast.slice(0, -1),
        historyFuture: [cloneProject(state.project), ...state.historyFuture].slice(0, MAX_HISTORY),
        isDirty: true,
        statusMessage: 'Undone'
      };
    }),

  redo: () =>
    set((state) => {
      if (state.historyFuture.length === 0) return state;
      const next = state.historyFuture[0]!;
      return {
        project: next,
        historyPast: [...state.historyPast, cloneProject(state.project)].slice(-MAX_HISTORY),
        historyFuture: state.historyFuture.slice(1),
        isDirty: true,
        statusMessage: 'Redone'
      };
    }),

  addSegment: () =>
    set((state) => {
      const segId = createId('seg');
      const updated = commitMutation(state, (draft) => {
        draft.segments.push({
          id: segId,
          name: `Scene ${draft.segments.length + 1}`,
          duration: 5,
          backgroundId: 'park',
          syncWalkToBackground: true,
          manualScrollSpeed: null,
          transitionOut: { type: 'fade', duration: 0.6 },
          items: [],
          audio: []
        });
      });
      return { ...updated, selectedSegmentId: segId, selectedItemId: null };
    }),

  duplicateSegment: (segmentId) =>
    set((state) => {
      const newId = createId('seg');
      const updated = commitMutation(state, (draft) => {
        const idx = draft.segments.findIndex((s) => s.id === segmentId);
        if (idx === -1) return;
        const copy = JSON.parse(JSON.stringify(draft.segments[idx])) as Segment;
        copy.id = newId;
        copy.name = `${copy.name} (Copy)`;
        copy.items = copy.items.map((item) => ({ ...item, id: createId(item.kind) }));
        draft.segments.splice(idx + 1, 0, copy);
      });
      return { ...updated, selectedSegmentId: newId };
    }),

  deleteSegment: (segmentId) =>
    set((state) => {
      if (state.project.segments.length <= 1) return state;
      let nextSelected = state.selectedSegmentId;
      const updated = commitMutation(state, (draft) => {
        draft.segments = draft.segments.filter((s) => s.id !== segmentId);
        if (nextSelected === segmentId) {
          nextSelected = draft.segments[0]?.id ?? '';
        }
      });
      return { ...updated, selectedSegmentId: nextSelected, selectedItemId: null };
    }),

  reorderSegments: (fromIndex, toIndex) =>
    set((state) =>
      commitMutation(state, (draft) => {
        if (
          fromIndex < 0 ||
          toIndex < 0 ||
          fromIndex >= draft.segments.length ||
          toIndex >= draft.segments.length
        ) {
          return;
        }
        const [moved] = draft.segments.splice(fromIndex, 1);
        if (moved) draft.segments.splice(toIndex, 0, moved);
      })
    ),

  updateSegment: (segmentId, patch) =>
    set((state) =>
      commitMutation(state, (draft) => {
        const seg = draft.segments.find((s) => s.id === segmentId);
        if (seg) Object.assign(seg, patch);
      })
    ),

  setSegmentTransition: (segmentId, type, duration) =>
    set((state) =>
      commitMutation(state, (draft) => {
        const seg = draft.segments.find((s) => s.id === segmentId);
        if (seg) seg.transitionOut = { type, duration };
      })
    ),

  addItem: (item) =>
    set((state) => {
      const updated = commitMutation(state, (draft) => {
        const seg = draft.segments.find((s) => s.id === state.selectedSegmentId);
        if (seg) seg.items.push(item);
      });
      return { ...updated, selectedItemId: item.id, statusMessage: `Added ${item.name}` };
    }),

  updateItem: (itemId, patch) =>
    set((state) =>
      commitMutation(state, (draft) => {
        const seg = draft.segments.find((s) => s.id === state.selectedSegmentId);
        if (!seg) return;
        const idx = seg.items.findIndex((it) => it.id === itemId);
        if (idx !== -1) {
          seg.items[idx] = { ...seg.items[idx]!, ...patch } as StageItem;
        }
      })
    ),

  deleteItem: (itemId) =>
    set((state) => {
      const updated = commitMutation(state, (draft) => {
        const seg = draft.segments.find((s) => s.id === state.selectedSegmentId);
        if (seg) seg.items = seg.items.filter((it) => it.id !== itemId);
      });
      return {
        ...updated,
        selectedItemId: state.selectedItemId === itemId ? null : state.selectedItemId
      };
    }),

  duplicateItem: (itemId) =>
    set((state) => {
      let createdId: string | null = null;
      const updated = commitMutation(state, (draft) => {
        const seg = draft.segments.find((s) => s.id === state.selectedSegmentId);
        if (!seg) return;
        const src = seg.items.find((it) => it.id === itemId);
        if (!src) return;
        const copy = JSON.parse(JSON.stringify(src)) as StageItem;
        copy.id = createId(src.kind);
        copy.name = `${src.name} (Copy)`;
        copy.x += 40;
        copy.y += 16;
        seg.items.push(copy);
        createdId = copy.id;
      });
      return { ...updated, selectedItemId: createdId };
    }),

  copyItem: (itemId) =>
    set((state) => {
      const seg = state.project.segments.find((s) => s.id === state.selectedSegmentId);
      const src = seg?.items.find((it) => it.id === itemId);
      if (!src) return state;
      return {
        clipboardItem: JSON.parse(JSON.stringify(src)) as StageItem,
        statusMessage: `Copied ${src.name}`
      };
    }),

  pasteItem: () =>
    set((state) => {
      if (!state.clipboardItem) return state;
      const pasted = JSON.parse(JSON.stringify(state.clipboardItem)) as StageItem;
      pasted.id = createId(pasted.kind);
      pasted.x += 36;
      const updated = commitMutation(state, (draft) => {
        const seg = draft.segments.find((s) => s.id === state.selectedSegmentId);
        if (seg) seg.items.push(pasted);
      });
      return { ...updated, selectedItemId: pasted.id, statusMessage: `Pasted ${pasted.name}` };
    }),

  addAudioTrack: (track) =>
    set((state) =>
      commitMutation(state, (draft) => {
        const seg = draft.segments.find((s) => s.id === state.selectedSegmentId);
        if (seg) seg.audio.push(track);
      })
    ),

  removeAudioTrack: (trackId) =>
    set((state) =>
      commitMutation(state, (draft) => {
        const seg = draft.segments.find((s) => s.id === state.selectedSegmentId);
        if (seg) seg.audio = seg.audio.filter((a) => a.id !== trackId);
      })
    )
}));
