"use client";

import { create } from "zustand";
import type { ProjectFiles } from "@/lib/starter-files";

export type WorkspaceTab = "preview" | "code";
export type DeviceMode = "desktop" | "mobile";

interface WorkspaceState {
  files: ProjectFiles;
  streamingFiles: ProjectFiles;
  modifiedPaths: string[];
  activeFile: string;
  activeTab: WorkspaceTab;
  deviceMode: DeviceMode;
  followAgent: boolean;
  isGenerating: boolean;
  previewKey: number;

  initWorkspace: (files: ProjectFiles) => void;
  setFiles: (files: ProjectFiles) => void;
  upsertStreamingFile: (path: string, content: string) => void;
  commitFile: (path: string, content: string) => void;
  removeFile: (path: string) => void;
  clearStreaming: () => void;
  resetModifiedPaths: () => void;
  setActiveFile: (path: string) => void;
  setActiveTab: (tab: WorkspaceTab) => void;
  setDeviceMode: (mode: DeviceMode) => void;
  setFollowAgent: (follow: boolean) => void;
  toggleFollowAgent: () => void;
  setIsGenerating: (generating: boolean) => void;
  refreshPreview: () => void;
}

export const useWorkspaceStore = create<WorkspaceState>((set) => ({
  files: {},
  streamingFiles: {},
  modifiedPaths: [],
  activeFile: "/App.tsx",
  activeTab: "preview",
  deviceMode: "desktop",
  followAgent: true,
  isGenerating: false,
  previewKey: 0,

  initWorkspace: (files) =>
    set((state) => ({
      files,
      streamingFiles: {},
      modifiedPaths: [],
      activeFile: files["/App.tsx"] ? "/App.tsx" : Object.keys(files)[0] ?? "/App.tsx",
      activeTab: "preview",
      followAgent: true,
      isGenerating: false,
      previewKey: state.previewKey + 1,
    })),

  setFiles: (files) =>
    set((state) => ({
      files,
      activeFile: files[state.activeFile]
        ? state.activeFile
        : files["/App.tsx"]
        ? "/App.tsx"
        : Object.keys(files)[0] ?? "/App.tsx",
      previewKey: state.previewKey + 1,
    })),

  upsertStreamingFile: (path, content) =>
    set((state) => {
      const normalized = path.startsWith("/") ? path : `/${path}`;
      const modified = state.modifiedPaths.includes(normalized)
        ? state.modifiedPaths
        : [...state.modifiedPaths, normalized];
      return {
        streamingFiles: {
          ...state.streamingFiles,
          [normalized]: content,
        },
        modifiedPaths: modified,
      };
    }),

  commitFile: (path, content) =>
    set((state) => {
      const normalized = path.startsWith("/") ? path : `/${path}`;
      const nextStreaming = { ...state.streamingFiles };
      delete nextStreaming[normalized];
      const modified = state.modifiedPaths.includes(normalized)
        ? state.modifiedPaths
        : [...state.modifiedPaths, normalized];
      return {
        files: {
          ...state.files,
          [normalized]: content,
        },
        streamingFiles: nextStreaming,
        modifiedPaths: modified,
      };
    }),

  removeFile: (path) =>
    set((state) => {
      const normalized = path.startsWith("/") ? path : `/${path}`;
      const nextFiles = { ...state.files };
      delete nextFiles[normalized];
      const nextStreaming = { ...state.streamingFiles };
      delete nextStreaming[normalized];
      return {
        files: nextFiles,
        streamingFiles: nextStreaming,
        activeFile:
          state.activeFile === normalized
            ? nextFiles["/App.tsx"]
              ? "/App.tsx"
              : Object.keys(nextFiles)[0] ?? "/App.tsx"
            : state.activeFile,
      };
    }),

  clearStreaming: () =>
    set((state) => ({
      files: { ...state.files, ...state.streamingFiles },
      streamingFiles: {},
    })),

  resetModifiedPaths: () => set({ modifiedPaths: [] }),
  setActiveFile: (path) => set({ activeFile: path.startsWith("/") ? path : `/${path}` }),
  setActiveTab: (activeTab) => set({ activeTab }),
  setDeviceMode: (deviceMode) => set({ deviceMode }),
  setFollowAgent: (followAgent) => set({ followAgent }),
  toggleFollowAgent: () => set((state) => ({ followAgent: !state.followAgent })),
  setIsGenerating: (isGenerating) => set({ isGenerating }),
  refreshPreview: () => set((state) => ({ previewKey: state.previewKey + 1 })),
}));
