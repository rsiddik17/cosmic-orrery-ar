import { describe, it, expect, beforeEach } from 'vitest';
import { useAppStore } from '../src/store/useAppStore';

describe('useAppStore state machine', () => {
  beforeEach(() => {
    useAppStore.getState().resetAll();
  });

  it('transitions landing -> scanning -> orbit on AR entry and marker lock', () => {
    const store = useAppStore.getState();
    expect(store.appMode).toBe('landing');

    store.enterArMode();
    expect(useAppStore.getState().cameraSource).toBe('ar');
    expect(useAppStore.getState().appMode).toBe('scanning');
    expect(useAppStore.getState().trackingStatus).toBe('initializing');

    useAppStore.getState().setTrackingStatus('scanning');
    expect(useAppStore.getState().trackingStatus).toBe('scanning');

    useAppStore.getState().onMarkerFound();
    expect(useAppStore.getState().appMode).toBe('orbit');
    expect(useAppStore.getState().trackingStatus).toBe('locked');
  });

  it('enforces mutual exclusion between exploded and compare focus submodes', () => {
    const store = useAppStore.getState();
    store.enterPreviewMode();
    store.focusBody('saturn');

    expect(useAppStore.getState().appMode).toBe('focus');
    expect(useAppStore.getState().focusedBodyId).toBe('saturn');
    expect(useAppStore.getState().focusSubMode).toBe('surface');

    useAppStore.getState().setFocusSubMode('exploded');
    expect(useAppStore.getState().focusSubMode).toBe('exploded');

    useAppStore.getState().setFocusSubMode('compare');
    expect(useAppStore.getState().focusSubMode).toBe('compare');

    // Tapping the already active submode toggles back to surface
    useAppStore.getState().setFocusSubMode('compare');
    expect(useAppStore.getState().focusSubMode).toBe('surface');
  });

  it('keeps Focus Mode alive on AR tracking loss and routes back to scanning if untracked', () => {
    const store = useAppStore.getState();
    store.enterArMode();
    store.onMarkerFound();
    store.focusBody('saturn');

    // Marker lost > 1.5s while inspecting Saturn
    useAppStore.getState().onMarkerLostGraceExpired();
    expect(useAppStore.getState().appMode).toBe('focus');
    expect(useAppStore.getState().focusedBodyId).toBe('saturn');
    expect(useAppStore.getState().trackingStatus).toBe('lost');

    // Exiting focus while marker is untracked routes to scanning
    useAppStore.getState().exitFocus();
    expect(useAppStore.getState().appMode).toBe('scanning');
    expect(useAppStore.getState().focusedBodyId).toBeNull();
  });

  it('routes exitFocus to orbit when marker is locked or in 3D preview mode', () => {
    const store = useAppStore.getState();
    store.enterArMode();
    store.onMarkerFound();
    store.focusBody('earth');

    useAppStore.getState().exitFocus();
    expect(useAppStore.getState().appMode).toBe('orbit');

    // Switching preview -> ar while in focus preserves focused planet
    store.enterPreviewMode();
    store.focusBody('jupiter');
    useAppStore.getState().switchCameraSource('ar');
    expect(useAppStore.getState().cameraSource).toBe('ar');
    expect(useAppStore.getState().appMode).toBe('focus');
    expect(useAppStore.getState().focusedBodyId).toBe('jupiter');
  });

  it('pauses Quiz non-destructively on AR tracking loss and resumes same question on re-lock', () => {
    const store = useAppStore.getState();
    store.enterArMode();
    store.onMarkerFound();
    store.startQuiz(() => 0.1);

    const firstTarget = useAppStore.getState().quiz!.questions[0].targetBodyId;
    useAppStore.getState().submitQuizAnswer(firstTarget);
    useAppStore.getState().nextQuizQuestion();

    const secondTarget = useAppStore.getState().quiz!.questions[1].targetBodyId;
    useAppStore.getState().submitQuizAnswer(secondTarget);
    useAppStore.getState().nextQuizQuestion();

    expect(useAppStore.getState().quiz!.currentIndex).toBe(2);
    expect(useAppStore.getState().quiz!.score).toBe(2);

    // Marker lost > 1.5s mid-quiz
    useAppStore.getState().onMarkerLostGraceExpired();
    expect(useAppStore.getState().appMode).toBe('quiz');
    expect(useAppStore.getState().quiz!.trackingPaused).toBe(true);
    expect(useAppStore.getState().quiz!.currentIndex).toBe(2);
    expect(useAppStore.getState().quiz!.score).toBe(2);

    // Marker re-acquired
    useAppStore.getState().onMarkerFound();
    expect(useAppStore.getState().quiz!.trackingPaused).toBe(false);
    expect(useAppStore.getState().quiz!.currentIndex).toBe(2);
    expect(useAppStore.getState().quiz!.score).toBe(2);
  });

  it('enables AR dark cosmic starry backdrop by default and toggles cleanly', () => {
    expect(useAppStore.getState().arSpaceBackdrop).toBe(true);
    useAppStore.getState().toggleArSpaceBackdrop();
    expect(useAppStore.getState().arSpaceBackdrop).toBe(false);
    useAppStore.getState().toggleArSpaceBackdrop();
    expect(useAppStore.getState().arSpaceBackdrop).toBe(true);
  });
});
