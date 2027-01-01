import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { FocusTelemetryCard } from '../src/components/FocusTelemetryCard';
import { LayerAnnotationsOverlay } from '../src/components/LayerAnnotationsOverlay';
import { QuizOverlay } from '../src/components/QuizOverlay';
import { TrackingReticle } from '../src/components/TrackingReticle';
import { DiscoveryToast } from '../src/components/DiscoveryToast';
import { useAppStore } from '../src/store/useAppStore';

describe('FocusTelemetryCard, LayerAnnotationsOverlay, and QuizOverlay', () => {
  beforeEach(() => {
    useAppStore.getState().resetAll();
  });

  it('renders telemetry grid, scale ratio badge, and transcript in FocusTelemetryCard', async () => {
    const user = userEvent.setup();
    useAppStore.getState().enterPreviewMode();
    useAppStore.getState().focusBody('sun');
    useAppStore.getState().setFocusSubMode('compare');

    render(<FocusTelemetryCard onReplayNarration={vi.fn()} />);

    expect(screen.getByText('Matahari')).toBeInTheDocument();
    expect(screen.getByText('DIAMETER')).toBeInTheDocument();
    expect(screen.getByText('1.392.700 km')).toBeInTheDocument();
    expect(screen.getByText(/Skala ilustratif/i)).toBeInTheDocument();
    expect(screen.getByText(/109×/i)).toBeInTheDocument();

    // Toggle transcript visibility
    await user.click(screen.getByRole('button', { name: /Transkrip/i }));
    expect(screen.getByText(/bintang katai kuning di pusat Tata Surya/i)).toBeInTheDocument();
  });

  it('mounts LayerAnnotationsOverlay only in exploded submode and updates activeLayerIndex on click', async () => {
    const user = userEvent.setup();
    useAppStore.getState().enterPreviewMode();
    useAppStore.getState().focusBody('earth');

    const registerBindings = vi.fn();
    const { rerender } = render(
      <LayerAnnotationsOverlay onRegisterBindings={registerBindings} />
    );
    expect(screen.queryByText('Inti Dalam')).not.toBeInTheDocument();

    act(() => {
      useAppStore.getState().setFocusSubMode('exploded');
    });
    rerender(<LayerAnnotationsOverlay onRegisterBindings={registerBindings} />);

    expect(screen.getByText('Inti Dalam')).toBeInTheDocument();
    const mantelBtn = screen.getByRole('button', { name: /Mantel Silikat/i });
    // Tags start non-interactive until AnnotationProjector projects & reveals them
    expect(mantelBtn.style.pointerEvents).toBe('none');
    mantelBtn.style.opacity = '1';
    mantelBtn.style.pointerEvents = 'auto';

    await user.click(mantelBtn);
    expect(useAppStore.getState().activeLayerIndex).toBe(2);
  });

  it('runs a complete 5-question quiz flow, handles trackingPaused non-destructively, and shows Observatory rank', async () => {
    const user = userEvent.setup();
    useAppStore.getState().enterArMode();
    useAppStore.getState().onMarkerFound();
    useAppStore.getState().startQuiz(() => 0.15);

    render(<QuizOverlay />);

    expect(screen.getByText(/SOAL 01 \/ 05/i)).toBeInTheDocument();

    // Answer first question correctly
    const q0Target = useAppStore.getState().quiz!.questions[0].targetBodyId;
    act(() => {
      useAppStore.getState().submitQuizAnswer(q0Target);
    });
    expect(screen.getByText('BENAR')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Soal Berikutnya/i }));
    expect(screen.getByText(/SOAL 02 \/ 05/i)).toBeInTheDocument();

    // Simulate AR tracking loss mid-quiz (>1.5s) -> non-destructive pause preserves question 2 & score 1
    act(() => {
      useAppStore.getState().onMarkerLostGraceExpired();
    });
    expect(screen.getByText(/SOAL 02 \/ 05/i)).toBeInTheDocument();
    expect(screen.getByText(/JEDA TRACKING/i)).toBeInTheDocument();

    // Marker returns -> resume smoothly
    act(() => {
      useAppStore.getState().onMarkerFound();
    });

    // Complete remaining 4 questions correctly
    for (let i = 1; i < 5; i++) {
      const target = useAppStore.getState().quiz!.questions[i].targetBodyId;
      act(() => {
        useAppStore.getState().submitQuizAnswer(target);
      });
      await user.click(
        screen.getByRole('button', { name: i === 4 ? /Lihat Hasil/i : /Soal Berikutnya/i })
      );
    }

    expect(screen.getByText('5 / 5')).toBeInTheDocument();
    expect(screen.getByText('Astronom Utama')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Ulangi Kuis/i })).toBeInTheDocument();
  });

  it('shows AR warmup text while initializing and hides reticle when quiz is completed', () => {
    useAppStore.getState().enterArMode();
    const { rerender } = render(<TrackingReticle />);
    expect(screen.getByText(/Menyiapkan pelacakan/i)).toBeInTheDocument();

    act(() => {
      useAppStore.getState().setTrackingStatus('scanning');
    });
    rerender(<TrackingReticle />);
    expect(screen.getByText(/Arahkan kamera ke Kartu Peta Bintang/i)).toBeInTheDocument();

    // Complete quiz then lose marker -> reticle must stay hidden behind result card
    act(() => {
      useAppStore.getState().onMarkerFound();
      useAppStore.getState().startQuiz(() => 0.1);
      for (let i = 0; i < 5; i++) {
        const target = useAppStore.getState().quiz!.questions[i].targetBodyId;
        useAppStore.getState().submitQuizAnswer(target);
        useAppStore.getState().nextQuizQuestion();
      }
      useAppStore.getState().onMarkerLostGraceExpired();
    });
    rerender(<TrackingReticle />);
    expect(screen.queryByText(/Marker terlepas/i)).not.toBeInTheDocument();
  });

  it('renders full Observatory comet telemetry card and dismisses cleanly when closed', async () => {
    const user = userEvent.setup();
    useAppStore.getState().enterPreviewMode();
    useAppStore.getState().openDiscovery('halley-comet');

    render(<DiscoveryToast />);
    expect(screen.getByText(/Komet Halley/i)).toBeInTheDocument();
    expect(screen.getByText('DIAMETER INTI')).toBeInTheDocument();
    expect(screen.getByText('PERIODE ORBIT')).toBeInTheDocument();
    expect(screen.getByText('KECEPATAN')).toBeInTheDocument();
    expect(screen.getByText('KOMPOSISI')).toBeInTheDocument();
    expect(screen.getByText(/2061/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Tutup/i }));
    expect(useAppStore.getState().activeDiscoveryId).toBeNull();
  });

  it('renders full Observatory telemetry card for Earth Moon when Moon is tapped', async () => {
    const user = userEvent.setup();
    useAppStore.getState().enterPreviewMode();
    useAppStore.getState().openDiscovery('earth-moon');

    render(<DiscoveryToast />);
    expect(screen.getByText(/Bulan \(Luna\)/i)).toBeInTheDocument();
    expect(screen.getByText('3.474 km')).toBeInTheDocument();
    expect(screen.getByText('384.400 km')).toBeInTheDocument();
    expect(screen.getByText('27,3 Hari')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Tutup/i }));
    expect(useAppStore.getState().activeDiscoveryId).toBeNull();
  });
});
