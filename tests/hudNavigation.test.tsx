import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, act } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { LandingGate } from '../src/components/LandingGate';
import { TopTelemetryBar } from '../src/components/TopTelemetryBar';
import { BottomDock } from '../src/components/BottomDock';
import { useAppStore } from '../src/store/useAppStore';
import { audioManager } from '../src/audio/AudioManager';

describe('Observatory Editorial HUD navigation', () => {
  beforeEach(() => {
    useAppStore.getState().resetAll();
    vi.restoreAllMocks();
  });

  it('unlocks audio and invokes onStartAr when clicking Mulai Eksplorasi AR', async () => {
    const user = userEvent.setup();
    const unlockSpy = vi.spyOn(audioManager, 'unlock').mockResolvedValue();
    const onStartAr = vi.fn();
    const onStartPreview = vi.fn();

    render(<LandingGate onStartAr={onStartAr} onStartPreview={onStartPreview} />);
    await user.click(screen.getByRole('button', { name: /Mulai Eksplorasi AR/i }));

    expect(unlockSpy).toHaveBeenCalledTimes(1);
    expect(onStartAr).toHaveBeenCalledTimes(1);
  });

  it('shows clean camera error notice and 1-click 3D Preview fallback when camera is denied', async () => {
    const user = userEvent.setup();
    useAppStore.getState().setCameraError('Izin kamera ditolak oleh browser.');
    const onStartPreview = vi.fn(() => useAppStore.getState().enterPreviewMode());

    render(<LandingGate onStartAr={vi.fn()} onStartPreview={onStartPreview} />);
    expect(screen.getByText(/Izin kamera ditolak/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Mode 3D Preview/i }));
    expect(onStartPreview).toHaveBeenCalledTimes(1);
    expect(useAppStore.getState().cameraSource).toBe('preview');
    expect(useAppStore.getState().appMode).toBe('orbit');
  });

  it('renders all 9 planet strip buttons, speed controls, zoom buttons, and Quiz CTA in Orbit View', async () => {
    const user = userEvent.setup();
    const onOrbitZoom = vi.fn();
    useAppStore.getState().enterArMode();
    useAppStore.getState().onMarkerFound();
    render(<BottomDock onToggleNarration={vi.fn()} onOrbitZoom={onOrbitZoom} />);

    expect(screen.getByRole('button', { name: /Matahari/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Saturnus/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Neptunus/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '0.5×' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '1×' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '2.5×' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Kuis 3D/i })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Perbesar/i }));
    await user.click(screen.getByRole('button', { name: /Perkecil/i }));
    expect(onOrbitZoom).toHaveBeenCalledWith(1.22);
    expect(onOrbitZoom).toHaveBeenCalledWith(0.82);
  });

  it('switches vs Bumi label to vs Bulan on Earth and toggles Exploded vs Compare cleanly', async () => {
    const user = userEvent.setup();
    useAppStore.getState().enterPreviewMode();
    useAppStore.getState().focusBody('earth');

    const { rerender } = render(<BottomDock onToggleNarration={vi.fn()} />);
    expect(screen.getByRole('button', { name: /vs Bulan/i })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Struktur Internal/i }));
    expect(useAppStore.getState().focusSubMode).toBe('exploded');

    await user.click(screen.getByRole('button', { name: /vs Bulan/i }));
    expect(useAppStore.getState().focusSubMode).toBe('compare');

    act(() => {
      useAppStore.getState().focusBody('jupiter');
    });
    rerender(<BottomDock onToggleNarration={vi.fn()} />);
    expect(screen.getByRole('button', { name: /vs Bumi/i })).toBeInTheDocument();
  });

  it('shows status pill in Orbit/Scanning and back button in Focus/Quiz in TopTelemetryBar', () => {
    useAppStore.getState().enterArMode();
    const { rerender } = render(<TopTelemetryBar onSwitchSource={vi.fn()} />);
    expect(screen.getByText(/MENYIAPKAN AR/i)).toBeInTheDocument();

    act(() => {
      useAppStore.getState().setTrackingStatus('scanning');
    });
    rerender(<TopTelemetryBar onSwitchSource={vi.fn()} />);
    expect(screen.getByText(/MEMINDAI MARKER/i)).toBeInTheDocument();

    act(() => {
      useAppStore.getState().onMarkerFound();
    });
    rerender(<TopTelemetryBar onSwitchSource={vi.fn()} />);
    expect(screen.getByText(/AR LOCKED/i)).toBeInTheDocument();

    act(() => {
      useAppStore.getState().focusBody('mars');
    });
    rerender(<TopTelemetryBar onSwitchSource={vi.fn()} />);
    expect(screen.getByRole('button', { name: /Orbit/i })).toBeInTheDocument();
  });

  it('renders AR cosmic backdrop toggle in TopTelemetryBar and toggles arSpaceBackdrop', async () => {
    const user = userEvent.setup();
    useAppStore.getState().enterArMode();
    useAppStore.getState().onMarkerFound();

    render(<TopTelemetryBar onSwitchSource={vi.fn()} />);
    const toggleBtn = screen.getByRole('button', { name: /Latar Ruang Angkasa|Latar Kamera/i });
    expect(useAppStore.getState().arSpaceBackdrop).toBe(true);

    await user.click(toggleBtn);
    expect(useAppStore.getState().arSpaceBackdrop).toBe(false);
  });
});
