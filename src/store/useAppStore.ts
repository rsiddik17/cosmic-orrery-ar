import { create } from 'zustand';
import type { CelestialBodyId } from '../data/celestialBodies';
import { selectQuizRound, type QuizQuestion } from '../data/quizQuestions';

export type AppMode = 'landing' | 'scanning' | 'orbit' | 'focus' | 'quiz';
export type CameraSource = 'ar' | 'preview';
export type FocusSubMode = 'surface' | 'exploded' | 'compare';
export type TrackingStatus = 'idle' | 'initializing' | 'scanning' | 'locked' | 'grace' | 'lost';
export type OrbitSpeed = 0.5 | 1 | 2.5;
export type NarrationStatus = 'idle' | 'playing' | 'paused';
export type DiscoveryId = 'halley-comet' | 'earth-moon';

export interface QuizAnswerFeedback {
  selectedBodyId: CelestialBodyId;
  correctBodyId: CelestialBodyId;
  isCorrect: boolean;
  explanation: string;
}

export interface QuizSessionState {
  questions: QuizQuestion[];
  currentIndex: number;
  score: number;
  feedback: QuizAnswerFeedback | null;
  completed: boolean;
  trackingPaused: boolean;
}

export interface AppState {
  appMode: AppMode;
  cameraSource: CameraSource;
  trackingStatus: TrackingStatus;
  focusedBodyId: CelestialBodyId | null;
  focusSubMode: FocusSubMode;
  activeLayerIndex: number | null;
  isPlaying: boolean;
  orbitSpeed: OrbitSpeed;
  isMuted: boolean;
  narrationStatus: NarrationStatus;
  showTranscript: boolean;
  cameraError: string | null;
  quiz: QuizSessionState | null;
  activeDiscoveryId: DiscoveryId | null;
  arSpaceBackdrop: boolean;

  enterArMode: () => void;
  enterPreviewMode: () => void;
  switchCameraSource: (source: CameraSource) => void;
  toggleArSpaceBackdrop: () => void;
  setTrackingStatus: (status: TrackingStatus) => void;
  onMarkerFound: () => void;
  onMarkerLostGraceStart: () => void;
  onMarkerLostGraceExpired: () => void;
  focusBody: (id: CelestialBodyId) => void;
  exitFocus: () => void;
  setFocusSubMode: (subMode: FocusSubMode) => void;
  setActiveLayerIndex: (index: number | null) => void;
  togglePlay: () => void;
  setOrbitSpeed: (speed: OrbitSpeed) => void;
  toggleMute: () => void;
  setNarrationStatus: (status: NarrationStatus) => void;
  toggleTranscript: () => void;
  startQuiz: (rng?: () => number) => void;
  submitQuizAnswer: (bodyId: CelestialBodyId) => void;
  nextQuizQuestion: () => void;
  exitQuiz: () => void;
  openDiscovery: (id: DiscoveryId) => void;
  closeDiscovery: () => void;
  setCameraError: (message: string | null) => void;
  resetAll: () => void;
}

const INITIAL_STATE = {
  appMode: 'landing' as AppMode,
  cameraSource: 'ar' as CameraSource,
  trackingStatus: 'idle' as TrackingStatus,
  focusedBodyId: null as CelestialBodyId | null,
  focusSubMode: 'surface' as FocusSubMode,
  activeLayerIndex: null as number | null,
  isPlaying: true,
  orbitSpeed: 1 as OrbitSpeed,
  isMuted: false,
  narrationStatus: 'idle' as NarrationStatus,
  showTranscript: false,
  cameraError: null as string | null,
  quiz: null as QuizSessionState | null,
  activeDiscoveryId: null as DiscoveryId | null,
  arSpaceBackdrop: true,
};

export const useAppStore = create<AppState>((set, get) => ({
  ...INITIAL_STATE,

  enterArMode: () =>
    set({
      cameraSource: 'ar',
      appMode: 'scanning',
      trackingStatus: 'initializing',
      cameraError: null,
      activeDiscoveryId: null,
    }),

  enterPreviewMode: () =>
    set((state) => ({
      cameraSource: 'preview',
      appMode: state.appMode === 'landing' || state.appMode === 'scanning' ? 'orbit' : state.appMode,
      trackingStatus: 'locked',
      cameraError: null,
      quiz: state.quiz ? { ...state.quiz, trackingPaused: false } : null,
    })),

  switchCameraSource: (source) =>
    set((state) => {
      if (source === 'preview') {
        return {
          cameraSource: 'preview',
          trackingStatus: 'locked',
          cameraError: null,
          appMode: state.appMode === 'scanning' ? 'orbit' : state.appMode,
          quiz: state.quiz ? { ...state.quiz, trackingPaused: false } : null,
        };
      }
      // Switching preview -> ar: preserve Focus Mode in detached camera-space;
      // otherwise wait for marker lock in scanning mode (or pause quiz non-destructively)
      const nextMode: AppMode =
        state.appMode === 'focus'
          ? 'focus'
          : state.appMode === 'quiz'
            ? 'quiz'
            : 'scanning';
      return {
        cameraSource: 'ar',
        trackingStatus: 'initializing',
        cameraError: null,
        appMode: nextMode,
        quiz: state.quiz ? { ...state.quiz, trackingPaused: true } : null,
      };
    }),

  toggleArSpaceBackdrop: () =>
    set((state) => ({ arSpaceBackdrop: !state.arSpaceBackdrop })),

  setTrackingStatus: (status) => set({ trackingStatus: status }),

  onMarkerFound: () =>
    set((state) => {
      if (state.cameraSource !== 'ar') return state;
      return {
        trackingStatus: 'locked',
        appMode: state.appMode === 'scanning' ? 'orbit' : state.appMode,
        quiz: state.quiz ? { ...state.quiz, trackingPaused: false } : null,
      };
    }),

  onMarkerLostGraceStart: () =>
    set((state) => {
      if (state.cameraSource !== 'ar') return state;
      return { trackingStatus: 'grace' };
    }),

  onMarkerLostGraceExpired: () =>
    set((state) => {
      if (state.cameraSource !== 'ar') return state;
      if (state.appMode === 'focus') {
        // Detached camera-space Focus Mode survives marker loss
        return { trackingStatus: 'lost' };
      }
      if (state.appMode === 'quiz' && state.quiz) {
        // Non-destructive pause preserving currentIndex & score
        return {
          trackingStatus: 'lost',
          quiz: { ...state.quiz, trackingPaused: true },
        };
      }
      if (state.appMode === 'orbit') {
        return {
          appMode: 'scanning',
          trackingStatus: 'scanning',
        };
      }
      return { trackingStatus: 'lost' };
    }),

  focusBody: (id) =>
    set({
      appMode: 'focus',
      focusedBodyId: id,
      focusSubMode: 'surface',
      activeLayerIndex: null,
      narrationStatus: 'idle',
      showTranscript: false,
      quiz: null,
      activeDiscoveryId: null,
    }),

  exitFocus: () => {
    const { cameraSource, trackingStatus } = get();
    const shouldReturnToScan =
      cameraSource === 'ar' && trackingStatus !== 'locked' && trackingStatus !== 'grace';
    set({
      appMode: shouldReturnToScan ? 'scanning' : 'orbit',
      trackingStatus: shouldReturnToScan ? 'scanning' : trackingStatus,
      focusedBodyId: null,
      focusSubMode: 'surface',
      activeLayerIndex: null,
      narrationStatus: 'idle',
      showTranscript: false,
    });
  },

  setFocusSubMode: (subMode) =>
    set((state) => {
      const next: FocusSubMode = state.focusSubMode === subMode ? 'surface' : subMode;
      return {
        focusSubMode: next,
        activeLayerIndex: next === 'exploded' ? 0 : null,
      };
    }),

  setActiveLayerIndex: (index) => set({ activeLayerIndex: index }),

  togglePlay: () => set((state) => ({ isPlaying: !state.isPlaying })),

  setOrbitSpeed: (speed) => set({ orbitSpeed: speed }),

  toggleMute: () => set((state) => ({ isMuted: !state.isMuted })),

  setNarrationStatus: (status) =>
    set((state) => ({
      narrationStatus: status,
      showTranscript: status === 'playing' ? true : state.showTranscript,
    })),

  toggleTranscript: () => set((state) => ({ showTranscript: !state.showTranscript })),

  startQuiz: (rng) => {
    const { cameraSource, trackingStatus } = get();
    const trackingPaused =
      cameraSource === 'ar' && trackingStatus !== 'locked' && trackingStatus !== 'grace';
    set({
      appMode: 'quiz',
      focusedBodyId: null,
      focusSubMode: 'surface',
      activeLayerIndex: null,
      narrationStatus: 'idle',
      showTranscript: false,
      activeDiscoveryId: null,
      quiz: {
        questions: selectQuizRound(5, rng),
        currentIndex: 0,
        score: 0,
        feedback: null,
        completed: false,
        trackingPaused,
      },
    });
  },

  submitQuizAnswer: (bodyId) =>
    set((state) => {
      const quiz = state.quiz;
      if (!quiz || quiz.completed || quiz.feedback || quiz.trackingPaused) return state;
      const current = quiz.questions[quiz.currentIndex];
      if (!current) return state;
      const isCorrect = current.targetBodyId === bodyId;
      return {
        quiz: {
          ...quiz,
          score: isCorrect ? quiz.score + 1 : quiz.score,
          feedback: {
            selectedBodyId: bodyId,
            correctBodyId: current.targetBodyId,
            isCorrect,
            explanation: current.explanation,
          },
        },
      };
    }),

  nextQuizQuestion: () =>
    set((state) => {
      const quiz = state.quiz;
      if (!quiz || quiz.completed) return state;
      const nextIdx = quiz.currentIndex + 1;
      if (nextIdx >= quiz.questions.length) {
        return {
          quiz: {
            ...quiz,
            feedback: null,
            completed: true,
          },
        };
      }
      return {
        quiz: {
          ...quiz,
          currentIndex: nextIdx,
          feedback: null,
        },
      };
    }),

  exitQuiz: () => {
    const { cameraSource, trackingStatus } = get();
    const shouldReturnToScan =
      cameraSource === 'ar' && trackingStatus !== 'locked' && trackingStatus !== 'grace';
    set({
      appMode: shouldReturnToScan ? 'scanning' : 'orbit',
      trackingStatus: shouldReturnToScan ? 'scanning' : trackingStatus,
      quiz: null,
    });
  },

  openDiscovery: (id) => set({ activeDiscoveryId: id }),

  closeDiscovery: () => set({ activeDiscoveryId: null }),

  setCameraError: (message) =>
    set({
      cameraError: message,
      appMode: 'landing',
      trackingStatus: 'idle',
    }),

  resetAll: () => set({ ...INITIAL_STATE }),
}));
