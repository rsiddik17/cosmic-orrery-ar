import { AnimatePresence, motion } from 'framer-motion';
import { getBodyById } from '../data/celestialBodies';
import { getObservatoryRank } from '../data/quizQuestions';
import { useAppStore } from '../store/useAppStore';

export function QuizOverlay() {
  const appMode = useAppStore((s) => s.appMode);
  const quiz = useAppStore((s) => s.quiz);
  const nextQuizQuestion = useAppStore((s) => s.nextQuizQuestion);
  const startQuiz = useAppStore((s) => s.startQuiz);
  const exitQuiz = useAppStore((s) => s.exitQuiz);

  if (appMode !== 'quiz' || !quiz) return null;

  const total = quiz.questions.length;
  const current = quiz.questions[quiz.currentIndex];
  const isLast = quiz.currentIndex + 1 >= total;

  if (quiz.completed) {
    const rank = getObservatoryRank(quiz.score, total);
    return (
      <motion.div
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
        className="pointer-events-auto fixed inset-0 z-20 flex items-center justify-center px-5"
      >
        <div className="glass-panel-strong w-full max-w-sm rounded-[var(--radius-md)] p-6 text-center">
          <p className="micro-label text-[var(--accent-brass)]">HASIL KUIS OBSERVATORIUM</p>
          <p className="font-serif mt-2 text-5xl text-[var(--ink-primary)]">
            {quiz.score} / {total}
          </p>
          <p className="mt-2 text-base font-medium text-[var(--ink-primary)]">{rank}</p>
          <p className="mt-1 text-xs text-[var(--ink-secondary)]">
            {quiz.score >= 4
              ? 'Penguasaan Tata Surya yang sangat presisi.'
              : 'Eksplorasi lebih banyak planet untuk meningkatkan skor observasimu.'}
          </p>

          <div className="mt-6 flex flex-col gap-2.5">
            <button
              type="button"
              onClick={() => startQuiz()}
              className="min-h-[44px] w-full rounded-[var(--radius-pill)] bg-[var(--accent-brass)] px-5 text-sm font-semibold text-[var(--accent-brass-ink)] transition-transform hover:brightness-105 active:scale-[0.985]"
            >
              Ulangi Kuis
            </button>
            <button
              type="button"
              onClick={exitQuiz}
              className="glass-pill min-h-[42px] w-full px-5 text-sm font-medium text-[var(--ink-primary)] transition-colors hover:bg-[var(--surface-hover)]"
            >
              Kembali ke Orbit
            </button>
          </div>
        </div>
      </motion.div>
    );
  }

  return (
    <>
      {/* Top Question Prompt Card */}
      <motion.div
        key={current.id}
        initial={{ opacity: 0, y: -8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
        className="pointer-events-none fixed inset-x-0 top-[74px] z-20 flex justify-center px-4"
      >
        <div className="glass-panel-strong pointer-events-auto w-full max-w-[520px] rounded-[var(--radius-md)] px-4 py-4">
          <div className="flex items-center justify-between gap-2">
            <span className="font-telemetry text-xs tracking-[0.14em] text-[var(--accent-brass)]">
              SOAL {String(quiz.currentIndex + 1).padStart(2, '0')} / {String(total).padStart(2, '0')}
            </span>
            <div className="flex items-center gap-2">
              {quiz.trackingPaused && (
                <span className="rounded-full border border-[var(--border-accent)] bg-[var(--accent-brass-soft)] px-2.5 py-0.5 font-telemetry text-[11px] tracking-[0.1em] text-[var(--accent-brass)]">
                  JEDA TRACKING
                </span>
              )}
              <span className="font-telemetry text-xs tracking-[0.1em] text-[var(--ink-secondary)]">
                SKOR {quiz.score}
              </span>
            </div>
          </div>

          <p className="mt-2.5 text-base font-medium leading-snug text-[var(--ink-primary)]">
            {current.prompt}
          </p>
          <p className="mt-1.5 text-[13px] text-[var(--ink-muted)]">
            Tap langsung planet yang dimaksud pada model 3D.
          </p>
        </div>
      </motion.div>

      {/* Bottom Answer Feedback Toast */}
      <AnimatePresence mode="wait">
        {quiz.feedback && (
          <motion.div
            key="quiz-feedback"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            className="pointer-events-none fixed inset-x-0 bottom-0 z-20 flex justify-center px-4 safe-bottom"
          >
            <div className="glass-panel-strong pointer-events-auto w-full max-w-[520px] rounded-[var(--radius-md)] p-4">
              <div className="flex items-center justify-between gap-3">
                <span
                  className="font-telemetry text-xs font-medium tracking-[0.14em]"
                  style={{
                    color: quiz.feedback.isCorrect
                      ? 'var(--status-locked)'
                      : 'var(--status-error)',
                  }}
                >
                  {quiz.feedback.isCorrect ? 'BENAR' : 'KURANG TEPAT'}
                </span>
                {!quiz.feedback.isCorrect && (
                  <span className="font-telemetry text-[11px] text-[var(--ink-secondary)]">
                    Jawaban: {getBodyById(quiz.feedback.correctBodyId).nameId}
                  </span>
                )}
              </div>

              <p className="mt-2 text-sm leading-relaxed text-[var(--ink-secondary)]">
                {quiz.feedback.explanation}
              </p>

              <button
                type="button"
                onClick={nextQuizQuestion}
                className="mt-3.5 min-h-[46px] w-full rounded-[var(--radius-sm)] border border-[var(--border-accent)] bg-[var(--accent-brass-soft)] px-4 text-sm font-semibold text-[var(--accent-brass)] transition-colors hover:bg-[rgba(229,184,105,0.24)]"
              >
                {isLast ? 'Lihat Hasil →' : 'Soal Berikutnya →'}
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
