import { useState } from 'react';
import {
  Compass,
  Grid3X3,
  Gamepad2,
  Flower2,
  Flame,
  Volume2,
  VolumeX,
  History,
} from 'lucide-react';
import type { KanaItem, KanaRow, ScriptMode } from './data/kanaData';
import { APP_VERSION } from './data/versionHistory';
import { useProgress } from './hooks/useProgress';
import { playTapSfx } from './utils/audio';
import { LearnTab } from './components/LearnTab';
import { ChartTab } from './components/ChartTab';
import { PracticeTab } from './components/PracticeTab';
import { ProgressTab } from './components/ProgressTab';
import { KanaDetailSheet } from './components/KanaDetailSheet';
import { LessonModal } from './components/LessonModal';

type TabId = 'learn' | 'chart' | 'practice' | 'progress';

export function App() {
  const {
    state,
    recordCorrect,
    recordMistake,
    completeLesson,
    updateBestSprint,
    updateSettings,
    resetProgress,
  } = useProgress();

  const [activeTab, setActiveTab] = useState<TabId>('learn');
  const [activeLessonRow, setActiveLessonRow] = useState<KanaRow | null>(null);
  const [inspected, setInspected] = useState<{
    item: KanaItem;
    script: ScriptMode;
  } | null>(null);

  const { scriptMode, soundEffects, slowSpeech } = state.settings;

  const handleChangeTab = (tab: TabId) => {
    playTapSfx(soundEffects);
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="app-shell">
      {/* Top Brand Header */}
      <header className="top-header">
        <div className="brand-lockup">
          <img
            src="/harukana-crest.png"
            alt="春假名 HaruKana 標誌"
            className="brand-crest"
          />
          <div>
            <h1 className="brand-title">春假名</h1>
            <p className="brand-subtitle">HaruKana · はるかな</p>
          </div>
        </div>

        <div className="header-pills">
          <button
            type="button"
            className="streak-pill"
            onClick={() => handleChangeTab('progress')}
            aria-label={`已連續學習 ${state.streakDays} 天`}
          >
            <Flame size={15} />
            <span>{state.streakDays} 天</span>
          </button>

          <button
            type="button"
            className="icon-circle-btn"
            onClick={() => updateSettings({ soundEffects: !soundEffects })}
            aria-label={soundEffects ? '關閉按鍵音效' : '開啟按鍵音效'}
            title={soundEffects ? '音效開啟中' : '音效已靜音'}
          >
            {soundEffects ? <Volume2 size={17} /> : <VolumeX size={17} />}
          </button>
        </div>
      </header>

      {/* Active Tab Content */}
      <main style={{ flex: 1 }}>
        {activeTab === 'learn' && (
          <LearnTab
            script={scriptMode}
            mastery={state.mastery}
            soundEffects={soundEffects}
            onChangeScript={(s) => updateSettings({ scriptMode: s })}
            onStartLesson={(row) => setActiveLessonRow(row)}
            onInspectKana={(item) =>
              setInspected({ item, script: scriptMode })
            }
          />
        )}

        {activeTab === 'chart' && (
          <ChartTab
            script={scriptMode}
            mastery={state.mastery}
            soundEffects={soundEffects}
            slowSpeech={slowSpeech}
            onChangeScript={(s) => updateSettings({ scriptMode: s })}
            onInspectKana={(item) =>
              setInspected({ item, script: scriptMode })
            }
          />
        )}

        {activeTab === 'practice' && (
          <PracticeTab
            script={scriptMode}
            mastery={state.mastery}
            bestSprintScore={state.bestSprintScore}
            soundEffects={soundEffects}
            slowSpeech={slowSpeech}
            onChangeScript={(s) => updateSettings({ scriptMode: s })}
            onRecordCorrect={recordCorrect}
            onRecordMistake={recordMistake}
            onUpdateBestSprint={updateBestSprint}
          />
        )}

        {activeTab === 'progress' && (
          <ProgressTab
            state={state}
            onUpdateSettings={updateSettings}
            onResetProgress={resetProgress}
            onInspectKana={(item, script) => setInspected({ item, script })}
          />
        )}
      </main>

      {/* Credit & Version Footer */}
      <footer className="app-footer">
        <div className="footer-credit">
          Built by <strong>Wilson from CMC</strong>
        </div>
        <button
          type="button"
          id="btn-footer-version"
          className="footer-version-btn"
          onClick={() => {
            playTapSfx(soundEffects);
            setActiveTab('progress');
            window.setTimeout(() => {
              document
                .getElementById('version-history-card')
                ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }, 80);
          }}
        >
          <History size={12} />
          <span>{APP_VERSION} · 版本紀錄</span>
        </button>
      </footer>

      {/* Bottom Floating iOS Tab Bar */}
      <div className="bottom-nav-wrap">
        <nav className="bottom-nav" aria-label="主要導覽">
          <button
            type="button"
            id="nav-learn"
            className={`nav-item ${activeTab === 'learn' ? 'active' : ''}`}
            onClick={() => handleChangeTab('learn')}
          >
            <Compass size={21} />
            <span>旅程</span>
          </button>

          <button
            type="button"
            id="nav-chart"
            className={`nav-item ${activeTab === 'chart' ? 'active' : ''}`}
            onClick={() => handleChangeTab('chart')}
          >
            <Grid3X3 size={21} />
            <span>五十音表</span>
          </button>

          <button
            type="button"
            id="nav-practice"
            className={`nav-item ${activeTab === 'practice' ? 'active' : ''}`}
            onClick={() => handleChangeTab('practice')}
          >
            <Gamepad2 size={21} />
            <span>小遊戲</span>
          </button>

          <button
            type="button"
            id="nav-progress"
            className={`nav-item ${activeTab === 'progress' ? 'active' : ''}`}
            onClick={() => handleChangeTab('progress')}
          >
            <Flower2 size={21} />
            <span>花園</span>
          </button>
        </nav>
      </div>

      {/* Kana Detail Bottom Sheet */}
      {inspected && (
        <KanaDetailSheet
          item={inspected.item}
          initialScript={inspected.script}
          soundEffects={soundEffects}
          onClose={() => setInspected(null)}
        />
      )}

      {/* Fullscreen Guided Lesson Modal */}
      {activeLessonRow && (
        <LessonModal
          row={activeLessonRow}
          script={scriptMode}
          soundEffects={soundEffects}
          slowSpeech={slowSpeech}
          onRecordCorrect={recordCorrect}
          onRecordMistake={recordMistake}
          onCompleteLesson={completeLesson}
          onClose={() => setActiveLessonRow(null)}
        />
      )}
    </div>
  );
}

export default App;
