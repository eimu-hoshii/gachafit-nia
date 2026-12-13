import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  Dumbbell,
  Flame,
  Calendar as CalendarIcon,
  RotateCcw,
  Play,
  CheckCircle2,
  Sparkles,
  ChevronRight,
  ChevronLeft,
  Sliders,
  Trophy,
  Zap,
  SkipForward,
  Plus,
  Minus,
  Target,
  Wrench,
  FileJson,
  Cloud,
  UploadCloud,
  DownloadCloud,
  Download,
  Upload,
  X,
  TrendingUp,
  Edit3,
  Trash2,
  ArrowUp,
  ArrowDown
} from 'lucide-react';
import defaultExercises from './data/exercises.json';
import { INITIAL_PAST_HISTORY } from './data/pastHistory';
import {
  DUMBBELL_STEPS,
  DUMBBELL_PRESETS,
  TUBE_PRESETS,
  COMBINED_TUBE_PRESETS,
  HARDWARE_GALLERY,
  SPECIALIZED_COURSES,
  PROGRESSION_RULE_TEXT
} from './data/hardware';
import { soundManager } from './utils/soundAndSpeech';
import { cloudSync } from './utils/cloudSync';
import GearVisualizer from './components/GearVisualizer';
import StatsAnalytics, { getRecoveryStatusList, detectBodyPart } from './components/StatsAnalytics';
import { EditExerciseModal, AddExercisePickerModal } from './components/MenuCustomizerModals';

const STORAGE_KEY = 'gachafit_nia_state_v3';
const LEGACY_KEYS = ['gachafit_nia_state_v2', 'gachafit_nia_state_v1'];

// 今日の日付キー (YYYY-MM-DD)
function getDateKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

// 連続達成日数（ストリーク）の算出
function calculateStreak(historyMap) {
  let streak = 0;
  const cursor = new Date();
  const todayKey = getDateKey(cursor);

  if (!historyMap[todayKey]) {
    cursor.setDate(cursor.getDate() - 1);
  }

  while (true) {
    const key = getDateKey(cursor);
    if (historyMap[key]) {
      streak += 1;
      cursor.setDate(cursor.getDate() - 1);
    } else {
      break;
    }
  }
  return streak;
}

export default function App() {
  // LocalStorageからの初期状態復元（旧バージョンからの履歴・設定シームレス引き継ぎ）
  const [savedState, setSavedState] = useState(() => {
    try {
      let raw = localStorage.getItem(STORAGE_KEY);
      let legacyData = {};
      if (!raw) {
        // 旧キーから履歴と設定を探索して引き継ぐ
        for (const lk of LEGACY_KEYS) {
          const lRaw = localStorage.getItem(lk);
          if (lRaw) {
            legacyData = JSON.parse(lRaw);
            break;
          }
        }
      }
      const source = raw ? JSON.parse(raw) : legacyData;
      if (source && Object.keys(source).length > 0) {
        return {
          syncProvider: source.syncProvider || 'gist',
          githubToken: source.githubToken || '',
          gistId: source.gistId || '57407a144f486faa900e00818e389a0b',
          cfSyncKey: source.cfSyncKey || '',
          lastSyncedAt: source.lastSyncedAt || null,
          voiceEnabled: source.voiceEnabled !== undefined ? source.voiceEnabled : true,
          menuCount: source.menuCount || 4,
          customExercises: null, // 最新のBARWING 24kg可変式＆20kgバーベル固定版を即時適用
          exerciseWeights: source.exerciseWeights || {}, // ダンベル種目ごとの個別保持重量（初期値で上書きしない）
          history: { ...INITIAL_PAST_HISTORY, ...(source.history || {}) }
        };
      }
    } catch {
      // パース失敗時はデフォルト値を使用
    }
    return {
      history: { ...INITIAL_PAST_HISTORY },
      voiceEnabled: true,
      menuCount: 4,
      customExercises: null,
      exerciseWeights: {},
      syncProvider: 'gist',
      githubToken: '',
      gistId: '57407a144f486faa900e00818e389a0b',
      cfSyncKey: '',
      lastSyncedAt: null
    };
  });

  // 状態変更時にLocalStorageへ自動保存
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(savedState));
    } catch {
      // ストレージ上限エラー時は無視
    }
  }, [savedState]);

  // 有効な種目マスターデータ（カスタム変更があれば優先）
  const exercisesMaster = useMemo(() => {
    if (Array.isArray(savedState.customExercises) && savedState.customExercises.length > 0) {
      return savedState.customExercises;
    }
    return defaultExercises;
  }, [savedState.customExercises]);

  // ダンベル種目の実効重量（ユーザー変更済みの個別保持値を最優先し、未設定時のみ初期値を使用）
  const getEffectiveDbWeight = (ex) => {
    if (!ex || ex.gear_type !== 'dumbbell') return null;
    const stored = savedState.exerciseWeights?.[ex.id];
    if (typeof stored === 'number' && DUMBBELL_STEPS.includes(stored)) {
      return stored;
    }
    if (typeof ex.default_weight === 'number' && DUMBBELL_STEPS.includes(ex.default_weight)) {
      return ex.default_weight;
    }
    return 10.5;
  };

  // 表示用のギア設定文字列（ダンベル種目は個別保持重量をリアルタイム反映）
  const getDisplayGearSetting = (ex) => {
    if (!ex) return '';
    if (ex.gear_type === 'dumbbell') {
      return `BARWING可変式ダンベル 片手 ${getEffectiveDbWeight(ex)}kg`;
    }
    return ex.gear_setting;
  };

  // ダンベル種目の個別保持重量を更新・永続保存
  const handleUpdateExerciseWeight = (exId, newKg) => {
    if (!exId || !DUMBBELL_STEPS.includes(newKg)) return;
    setSavedState((prev) => ({
      ...prev,
      exerciseWeights: {
        ...(prev.exerciseWeights || {}),
        [exId]: newKg
      }
    }));
    setTodaysMenu((prev) =>
      prev.map((item) =>
        item.id === exId && item.gear_type === 'dumbbell'
          ? { ...item, gear_setting: `BARWING可変式ダンベル 片手 ${newKg}kg` }
          : item
      )
    );
  };

  // ナビゲーションタブ: 'home' | 'workout' | 'calendar' | 'gear'
  const [activeTab, setActiveTab] = useState('home');

  // ガチャモード: 'push' | 'pull' | 'all'
  const [gachaMode, setGachaMode] = useState('all');
  // ギアフィルター: 'all'（同日混在自動防止） | 'dumbbell'（BARWING） | 'barbell'（20kg） | 'bodyweight_tube'（自重・チューブ）
  const [gearFilter, setGearFilter] = useState('all');
  // 回復度連動ガチャ（48h未満の疲労・回復中部位をガチャから自動除外）
  const [excludeFatigued, setExcludeFatigued] = useState(true);
  const [gachaNotice, setGachaNotice] = useState('');
  const [expandedFormId, setExpandedFormId] = useState(null);
  const [isSpinning, setIsSpinning] = useState(false);
  const [spinningPreview, setSpinningPreview] = useState([]);
  const [todaysMenu, setTodaysMenu] = useState([]);

  // ワークアウト進行管理
  const [activeCourseId, setActiveCourseId] = useState(null);
  const [currentExIndex, setCurrentExIndex] = useState(0);
  const [currentSet, setCurrentSet] = useState(1);
  const [completedSetsLog, setCompletedSetsLog] = useState({});
  const [actualRecordsLog, setActualRecordsLog] = useState({}); // { [exId]: [{ set, reps, weight }] }
  const [inputReps, setInputReps] = useState(10);
  const [inputWeight, setInputWeight] = useState('10.0kg');
  const [isInterval, setIsInterval] = useState(false);
  const [intervalSecLeft, setIntervalSecLeft] = useState(0);
  const [intervalTotalSec, setIntervalTotalSec] = useState(90);
  const [workoutFinished, setWorkoutFinished] = useState(false);

  // 手動メニューカスタマイズ管理
  const [editingExercise, setEditingExercise] = useState(null);
  const [showAddPickerModal, setShowAddPickerModal] = useState(false);

  // カレンダー表示月と選択日
  const [calendarMonth, setCalendarMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [selectedDateKey, setSelectedDateKey] = useState(getDateKey());

  // JSONマスターデータ編集モーダル
  const [showJsonModal, setShowJsonModal] = useState(false);
  const [jsonDraft, setJsonDraft] = useState('');
  const [jsonError, setJsonError] = useState('');

  // クラウド同期モーダル管理
  const [showSyncModal, setShowSyncModal] = useState(false);
  const [syncBusy, setSyncBusy] = useState(false);
  const [syncStatusMsg, setSyncStatusMsg] = useState('');

  const timerRef = useRef(null);
  const fileInputRef = useRef(null);

  const streakCount = useMemo(
    () => calculateStreak(savedState.history || {}),
    [savedState.history]
  );
  const totalDaysCount = useMemo(
    () => Object.keys(savedState.history || {}).length,
    [savedState.history]
  );
  const todayCompleted = Boolean(savedState.history?.[getDateKey()]);
  const isCloudConfigured = Boolean(
    (savedState.syncProvider === 'gist' && savedState.githubToken) ||
      (savedState.syncProvider === 'cf_kv' && savedState.cfSyncKey)
  );

  // 部位別回復ステータスのリアルタイム算出（メニュー連動）
  const recoveryStatusList = useMemo(
    () => getRecoveryStatusList(savedState.history || {}),
    [savedState.history]
  );
  const recoveryMap = useMemo(() => {
    const map = {};
    recoveryStatusList.forEach((r) => {
      map[r.id] = r;
    });
    return map;
  }, [recoveryStatusList]);

  // クラウドへ保存（Push）
  const handleCloudPush = async (overrideHistory = null, silent = false) => {
    const targetHistory = overrideHistory || savedState.history;
    const payload = {
      history: targetHistory,
      customExercises: savedState.customExercises,
      exerciseWeights: savedState.exerciseWeights || {},
      menuCount: savedState.menuCount
    };

    try {
      setSyncBusy(true);
      if (!silent) setSyncStatusMsg('クラウドへ送信中...');

      if (savedState.syncProvider === 'gist') {
        const res = await cloudSync.pushToGist({
          token: savedState.githubToken,
          gistId: savedState.gistId,
          payload
        });
        setSavedState((prev) => ({
          ...prev,
          gistId: res.gistId,
          lastSyncedAt: res.updatedAt || new Date().toISOString()
        }));
        if (!silent) {
          setSyncStatusMsg(`✅ GitHub Gistへ同期完了 (Gist ID: ${res.gistId})`);
        }
      } else {
        const res = await cloudSync.pushToCloudflareKV({
          syncKey: savedState.cfSyncKey,
          payload
        });
        setSavedState((prev) => ({
          ...prev,
          lastSyncedAt: res.updatedAt || new Date().toISOString()
        }));
        if (!silent) {
          setSyncStatusMsg('✅ Cloudflare KVへ同期完了！');
        }
      }
    } catch (err) {
      if (!silent) setSyncStatusMsg(`❌ ${err.message}`);
    } finally {
      setSyncBusy(false);
    }
  };

  // クラウドから取得＆マージ（Pull）
  const handleCloudPull = async () => {
    try {
      setSyncBusy(true);
      setSyncStatusMsg('クラウドから履歴を取得中...');

      const remoteData =
        savedState.syncProvider === 'gist'
          ? await cloudSync.pullFromGist({
              token: savedState.githubToken,
              gistId: savedState.gistId
            })
          : await cloudSync.pullFromCloudflareKV({
              syncKey: savedState.cfSyncKey
            });

      const mergedHistory = {
        ...INITIAL_PAST_HISTORY,
        ...(savedState.history || {}),
        ...(remoteData.history || {})
      };

      setSavedState((prev) => ({
        ...prev,
        history: mergedHistory,
        customExercises: remoteData.customExercises || prev.customExercises,
        exerciseWeights: {
          ...(prev.exerciseWeights || {}),
          ...(remoteData.exerciseWeights || {})
        },
        lastSyncedAt: new Date().toISOString()
      }));

      setSyncStatusMsg(
        `✅ 同期完了！全 ${Object.keys(mergedHistory).length} 日分の記録を統合しました`
      );
    } catch (err) {
      setSyncStatusMsg(`❌ ${err.message}`);
    } finally {
      setSyncBusy(false);
    }
  };

  // ローカルJSONファイルとしてバックアップ書き出し
  const handleExportBackupFile = () => {
    const dataStr = JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        history: savedState.history,
        customExercises: savedState.customExercises,
        exerciseWeights: savedState.exerciseWeights || {}
      },
      null,
      2
    );
    const blob = new Blob([dataStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `gachafit_backup_${getDateKey()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // ローカルJSONファイルからインポート＆マージ
  const handleImportBackupFile = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const parsed = JSON.parse(ev.target.result);
        const mergedHistory = {
          ...INITIAL_PAST_HISTORY,
          ...(savedState.history || {}),
          ...(parsed.history || {})
        };
        setSavedState((prev) => ({
          ...prev,
          history: mergedHistory,
          customExercises: parsed.customExercises || prev.customExercises,
          exerciseWeights: {
            ...(prev.exerciseWeights || {}),
            ...(parsed.exerciseWeights || {})
          }
        }));
        setSyncStatusMsg(
          `✅ ファイルから全 ${Object.keys(mergedHistory).length} 日分の履歴を統合しました`
        );
      } catch (err) {
        setSyncStatusMsg(`❌ ファイル読み込み失敗: ${err.message}`);
      }
    };
    reader.readAsText(file);
  };

  // 優先度付きランダム抽選（ダンベル主軸・バーベルサブ種目の出現優先度を低く調整）
  const pickWeightedExercises = (pool, count) => {
    const remaining = [...pool];
    const picked = [];
    while (picked.length < count && remaining.length > 0) {
      const weights = remaining.map((ex) => {
        if (ex.gacha_priority === 'sub') return 0.35;
        if (ex.gear_type === 'dumbbell') return 1.25;
        return 1.0;
      });
      const total = weights.reduce((a, b) => a + b, 0);
      let r = Math.random() * total;
      let chosenIdx = 0;
      for (let i = 0; i < weights.length; i++) {
        r -= weights[i];
        if (r <= 0) {
          chosenIdx = i;
          break;
        }
      }
      picked.push(remaining.splice(chosenIdx, 1)[0]);
    }
    return picked;
  };

  // ガチャ抽選実行（部位別回復度連動フィルタ＋ダンベル主軸＋同日混在を完全防止）
  const handleRollGacha = (isReroll = false) => {
    if (isSpinning) return;
    soundManager.initAudio();

    // 1. カテゴリフィルタ（push / pull / all）
    let basePool =
      gachaMode === 'all'
        ? exercisesMaster
        : exercisesMaster.filter((ex) => ex.category === gachaMode);

    // 2. 部位別回復度フィルタ（48時間未満の疲労・回復中部位を自動排除）
    let notice = '';
    const fatigued48 = recoveryStatusList.filter((p) => p.hoursSince < 48);
    const fatigued48Ids = fatigued48.map((p) => p.id);

    if (excludeFatigued && fatigued48Ids.length > 0) {
      const recoveredPool = basePool.filter(
        (ex) => !fatigued48Ids.includes(detectBodyPart(ex))
      );
      if (recoveredPool.length > 0) {
        basePool = recoveredPool;
        notice = `🛡️ 回復待ち部位（${fatigued48.map((p) => p.name).join('・')}）を自動除外して抽選しました`;
      } else {
        // 48h未満除外で0件になった場合は24h未満（🔴のみ除外）へ段階緩和
        const fatigued24 = recoveryStatusList.filter((p) => p.hoursSince < 24);
        const fatigued24Ids = fatigued24.map((p) => p.id);
        const relaxedPool = basePool.filter(
          (ex) => !fatigued24Ids.includes(detectBodyPart(ex))
        );
        if (relaxedPool.length > 0) {
          basePool = relaxedPool;
          notice = `⚠️ 選択モード内がほぼ回復中のため、24h未満（${fatigued24.map((p) => p.name).join('・')}）のみ除外に緩和しました`;
        } else {
          notice = '⚠️ 選択モード内の全部位が回復中のため、除外制限を解除して抽選しました';
        }
      }
    }

    // 3. ギアフィルタ（同日ダンベル/バーベル混在完全防止・おまかせ時はダンベル優先）
    const filterByGear = (list, gear) => {
      if (gear === 'dumbbell') return list.filter((ex) => ex.gear_type !== 'barbell');
      if (gear === 'barbell') return list.filter((ex) => ex.gear_type !== 'dumbbell');
      if (gear === 'bodyweight_tube') return list.filter((ex) => ['bodyweight', 'tube'].includes(ex.gear_type));
      return list;
    };

    let effectiveGear = gearFilter;
    if (gearFilter === 'all') {
      // メイン機材のBARWING可変式ダンベルを優先（80%ダンベル / 20%バーベル）
      effectiveGear = Math.random() < 0.8 ? 'dumbbell' : 'barbell';
    }

    let pool = filterByGear(basePool, effectiveGear);
    // おまかせ時に片側の回復済み候補が空ならもう一方のギアへフォールバック
    if (pool.length === 0 && gearFilter === 'all') {
      const altGear = effectiveGear === 'dumbbell' ? 'barbell' : 'dumbbell';
      pool = filterByGear(basePool, altGear);
    }

    // 候補が不足した場合はbasePoolへフォールバック
    if (pool.length === 0) pool = basePool;

    const count = Math.min(savedState.menuCount || 4, pool.length);

    setGachaNotice(notice);
    setIsSpinning(true);
    setWorkoutFinished(false);

    let tick = 0;
    const spinInterval = setInterval(() => {
      tick += 1;
      soundManager.playGachaTick(tick);
      const shuffled = pickWeightedExercises(pool, count);
      setSpinningPreview(shuffled);

      if (tick >= 8) {
        clearInterval(spinInterval);
        const finalPicked = pickWeightedExercises(pool, count);
        setTodaysMenu(finalPicked);
        setActiveCourseId(null);
        setIsSpinning(false);
        setCurrentExIndex(0);
        setCurrentSet(1);
        setCompletedSetsLog({});
        setActualRecordsLog({});
        setIsInterval(false);
        soundManager.playGachaReveal();
      }
    }, 85);
  };

  // 部位集中特化コース選択（資料ベース厳選プリセット）
  const handleSelectCourse = (course) => {
    if (isSpinning) return;
    soundManager.initAudio();
    const matched = course.exerciseIds
      .map((id) => exercisesMaster.find((ex) => ex.id === id))
      .filter(Boolean);

    if (matched.length === 0) return;

    setTodaysMenu(matched);
    setActiveCourseId(course.id);
    setCurrentExIndex(0);
    setCurrentSet(1);
    setCompletedSetsLog({});
    setActualRecordsLog({});
    setIsInterval(false);
    setWorkoutFinished(false);
    soundManager.playGachaReveal();
  };

  const currentExercise = todaysMenu[currentExIndex];

  // 種目またはセット切り替え時に、目標回数や個別保持重量から実績入力の初期値を自動設定
  useEffect(() => {
    if (!currentExercise) return;
    const existing = actualRecordsLog[currentExercise.id]?.find((r) => r.set === currentSet);
    if (existing) {
      setInputReps(existing.reps);
      setInputWeight(existing.weight);
    } else {
      const prevRecord = actualRecordsLog[currentExercise.id]?.[currentSet - 2];
      if (prevRecord) {
        setInputReps(prevRecord.reps);
        setInputWeight(prevRecord.weight);
      } else {
        const repMatch = currentExercise.reps?.match(/\d+/);
        setInputReps(repMatch ? parseInt(repMatch[0], 10) : 10);
        let defaultW = '10.5kg';
        if (currentExercise.gear_type === 'dumbbell') {
          defaultW = `${getEffectiveDbWeight(currentExercise)}kg`;
        } else if (currentExercise.gear_type === 'barbell' || currentExercise.gear_setting?.includes('20.0kg') || currentExercise.gear_setting?.includes('20kg')) {
          defaultW = '20.0kg';
        } else if (currentExercise.gear_type === 'bodyweight' || currentExercise.gear_setting?.includes('自重')) {
          defaultW = '自重';
        } else if (currentExercise.gear_type === 'tube' || currentExercise.gear_setting?.includes('チューブ')) {
          defaultW = 'チューブ';
        }
        setInputWeight(defaultW);
      }
    }
  }, [currentExercise, currentSet]);

  // 手動メニュー編成：種目の削除
  const handleDeleteExercise = (idx) => {
    setTodaysMenu((prev) => prev.filter((_, i) => i !== idx));
  };

  // 手動メニュー編成：種目の並び替え
  const handleMoveExercise = (idx, direction) => {
    setTodaysMenu((prev) => {
      const targetIdx = idx + direction;
      if (targetIdx < 0 || targetIdx >= prev.length) return prev;
      const copy = [...prev];
      const temp = copy[idx];
      copy[idx] = copy[targetIdx];
      copy[targetIdx] = temp;
      return copy;
    });
  };

  // 手動メニュー編成：種目設定の更新保存（ダンベル重量変更時は個別保持へ永続化）
  const handleSaveEditedExercise = (updatedEx, selectedDbKg = null) => {
    if (selectedDbKg != null && updatedEx.gear_type === 'dumbbell') {
      handleUpdateExerciseWeight(updatedEx.id, selectedDbKg);
    }
    setTodaysMenu((prev) =>
      prev.map((ex) => (ex.id === updatedEx.id ? updatedEx : ex))
    );
  };

  // 手動メニュー編成：ピッカーで選んだ種目の追加
  const handleAddPickedExercises = (pickedList) => {
    setTodaysMenu((prev) => {
      const existingIds = prev.map((p) => p.id);
      const newItems = pickedList.filter((item) => !existingIds.includes(item.id));
      return [...prev, ...newItems];
    });
  };

  // 手動メニュー編成：ゼロから作成ピッカーを開く
  const handleOpenManualBuilder = () => {
    soundManager.initAudio();
    setShowAddPickerModal(true);
  };

  // ワークアウト開始
  const startWorkout = (startIndex = 0) => {
    if (todaysMenu.length === 0) return;
    setCurrentExIndex(startIndex);
    setCurrentSet(1);
    setIsInterval(false);
    setWorkoutFinished(false);
    setActiveTab('workout');
  };

  // インターバルタイマーのカウントダウン処理（無音・完了時バイブレーションのみで音楽再生を保護）
  useEffect(() => {
    if (!isInterval) {
      if (timerRef.current) clearInterval(timerRef.current);
      return;
    }

    timerRef.current = setInterval(() => {
      setIntervalSecLeft((prev) => {
        const next = prev - 1;
        if (next <= 0) {
          clearInterval(timerRef.current);
          soundManager.playCountdownAlert(0); // 完了時バイブレーション
          handleAdvanceAfterInterval();
          return 0;
        }
        return next;
      });
    }, 1000);

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [isInterval, currentExIndex, currentSet, todaysMenu]);

  // インターバル終了後、次セットまたは次種目へ自動進行
  const handleAdvanceAfterInterval = () => {
    setIsInterval(false);
    const currentExercise = todaysMenu[currentExIndex];
    if (!currentExercise) return;

    if (currentSet < currentExercise.sets) {
      setCurrentSet((s) => s + 1);
    } else if (currentExIndex < todaysMenu.length - 1) {
      setCurrentExIndex((idx) => idx + 1);
      setCurrentSet(1);
    }
  };

  // 「セット完了」1タップ処理（実績レップ数・重量を記録）
  const handleCompleteSet = () => {
    const currentExercise = todaysMenu[currentExIndex];
    if (!currentExercise) return;

    const newRecord = {
      set: currentSet,
      reps: inputReps,
      weight: inputWeight || '10.0kg'
    };

    const exRecords = [
      ...(actualRecordsLog[currentExercise.id] || []).filter((r) => r.set !== currentSet),
      newRecord
    ].sort((a, b) => a.set - b.set);

    const updatedRecordsLog = {
      ...actualRecordsLog,
      [currentExercise.id]: exRecords
    };
    setActualRecordsLog(updatedRecordsLog);

    const updatedLog = {
      ...completedSetsLog,
      [currentExercise.id]: (completedSetsLog[currentExercise.id] || 0) + 1
    };
    setCompletedSetsLog(updatedLog);

    const isLastSetOfEx = currentSet >= currentExercise.sets;
    const isLastEx = currentExIndex >= todaysMenu.length - 1;

    if (isLastSetOfEx && isLastEx) {
      completeEntireWorkout(updatedLog, updatedRecordsLog);
      return;
    }

    soundManager.playSetDone();
    const sec = currentExercise.interval_sec || 90;
    setIntervalTotalSec(sec);
    setIntervalSecLeft(sec);
    setIsInterval(true);
  };

  // 全ワークアウト完了＆LocalStorage保存＆自動クラウド同期処理
  const completeEntireWorkout = (finalLog, finalRecordsLog = actualRecordsLog) => {
    setIsInterval(false);
    setWorkoutFinished(true);
    soundManager.playWorkoutComplete();

    const todayKey = getDateKey();
    const totalSets = todaysMenu.reduce((acc, ex) => acc + (ex.sets || 3), 0);

    const nextHistory = {
      ...(savedState.history || {}),
      [todayKey]: {
        completedAt: new Date().toISOString(),
        mode: activeCourseId || gachaMode,
        exercises: todaysMenu.map((ex) => ({
          id: ex.id,
          name: ex.name,
          target: ex.target,
          gear_setting: ex.gear_setting,
          sets: finalLog[ex.id] || ex.sets,
          records: finalRecordsLog[ex.id] || []
        })),
        totalSets
      }
    };

    setSavedState((prev) => ({
      ...prev,
      history: nextHistory
    }));

    // クラウド同期設定済みの場合はバックグラウンドで自動Push
    if (isCloudConfigured) {
      handleCloudPush(nextHistory, true);
    }
  };

  // カレンダーグリッド生成
  const calendarDays = useMemo(() => {
    const year = calendarMonth.getFullYear();
    const month = calendarMonth.getMonth();
    const firstDayOfWeek = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    const cells = [];
    for (let i = 0; i < firstDayOfWeek; i++) {
      cells.push(null);
    }
    for (let d = 1; d <= daysInMonth; d++) {
      const dateObj = new Date(year, month, d);
      cells.push({
        day: d,
        dateKey: getDateKey(dateObj)
      });
    }
    return cells;
  }, [calendarMonth]);

  return (
    <div
      className="min-h-screen bg-[#0B0B10] text-zinc-100 max-w-md mx-auto relative shadow-2xl border-x border-zinc-900/80"
      style={{
        paddingBottom: 'calc(6.5rem + env(safe-area-inset-bottom, 0px))'
      }}
    >
      {/* トップヘッダー：アプリタイトル＆クラウド同期＆連続ストリーク表示（スマホ上部見切れ・ノッチ・Dynamic Island完全保護） */}
      <header
        className="sticky top-0 z-30 backdrop-blur-xl bg-[#0B0B10]/95 border-b border-zinc-800/80 px-4 flex items-center justify-between"
        style={{
          paddingTop: 'max(env(safe-area-inset-top, 0px), 14px)',
          paddingBottom: '12px'
        }}
      >
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-rose-600 to-purple-700 flex items-center justify-center shadow-md shadow-rose-600/30">
            <Dumbbell className="w-5 h-5 text-white" />
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <h1 className="text-base font-black tracking-tight text-white">
                GachaFit
              </h1>
              <span className="text-[10px] font-extrabold px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-400 border border-rose-500/30">
                PRO
              </span>
            </div>
            <p className="text-[10px] text-zinc-400 font-medium">
              1タップ自宅トレ（胸・肩・腕・背中）
            </p>
          </div>
        </div>

        {/* クラウド同期ボタン ＆ ストリークバッジ */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setSyncStatusMsg('');
              setShowSyncModal(true);
            }}
            title="PC・スマホ間の履歴クラウド同期"
            className={`p-2 rounded-xl border transition ${
              isCloudConfigured
                ? 'bg-sky-500/15 border-sky-500/40 text-sky-300'
                : 'bg-zinc-900 border-zinc-800 text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Cloud className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('calendar')}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-zinc-900 border border-zinc-800 hover:border-rose-500/50 transition"
          >
            <Flame
              className={`w-4 h-4 ${
                streakCount > 0 ? 'text-orange-500 fill-orange-500' : 'text-zinc-500'
              }`}
            />
            <div className="text-left">
              <div className="text-[9px] text-zinc-400 leading-none">連続 / 累計</div>
              <div className="text-xs font-black text-white leading-tight">
                {streakCount}日 <span className="text-[10px] text-zinc-400">({totalDaysCount})</span>
              </div>
            </div>
          </button>
        </div>
      </header>

      {/* メインコンテンツ領域 */}
      <main className="px-4 pt-3 space-y-4">
        {/* ==================== ① ホーム（ルーレット／ガチャ画面） ==================== */}
        {activeTab === 'home' && (
          <div className="space-y-4">
            <div className="rounded-2xl bg-[#151520] border border-zinc-800/90 p-3.5 space-y-3">
              {/* 超回復ステータス ミニインジケーター（メニュー選定即時判断用） */}
              <div className="pb-2 border-b border-zinc-800/60 space-y-2">
                <div className="flex items-center justify-between flex-wrap gap-1">
                  <span className="text-[11px] font-black text-zinc-300 flex items-center gap-1">
                    <Flame className="w-3.5 h-3.5 text-rose-500" />
                    超回復レディネス:
                  </span>
                  <div className="flex items-center gap-1 flex-wrap">
                    {recoveryStatusList.map((p) => {
                      const isExcluded = excludeFatigued && p.hoursSince < 48;
                      return (
                        <span
                          key={p.id}
                          title={`${p.name}: ${p.status} (${p.hoursSince === Infinity ? '未実施' : Math.round(p.hoursSince) + 'h前'})${isExcluded ? ' [ガチャ除外中]' : ''}`}
                          className={`text-[9px] font-black px-1.5 py-0.5 rounded border transition ${
                            isExcluded
                              ? 'bg-rose-950/60 text-rose-400/70 border-rose-500/30 line-through'
                              : p.percent >= 100
                              ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                              : p.hoursSince < 24
                              ? 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                              : p.hoursSince < 48
                              ? 'bg-orange-500/15 text-orange-300 border-orange-500/30'
                              : 'bg-zinc-900 text-zinc-400 border-zinc-800'
                          }`}
                        >
                          {p.name}{p.percent >= 100 ? '🟢' : p.hoursSince < 24 ? '🔴' : p.hoursSince < 48 ? '🟠' : '🟡'}
                        </span>
                      );
                    })}
                  </div>
                </div>

                {/* 回復度連動ガチャON/OFFトグル */}
                <div className="flex items-center justify-between gap-2 bg-zinc-950/80 border border-zinc-800/80 rounded-xl px-2.5 py-1.5">
                  <div className="min-w-0 flex-1">
                    <div className="text-[10px] font-black text-zinc-200 flex items-center gap-1">
                      🛡️ 疲労部位を自動除外（48h未満）
                    </div>
                    <div className="text-[9px] text-zinc-400 truncate">
                      {(() => {
                        const fatigued = recoveryStatusList.filter((p) => p.hoursSince < 48);
                        if (!excludeFatigued) return 'OFF: 全部位を対象にガチャ抽選';
                        if (fatigued.length === 0) return '全5部位 回復完了◎（除外なし）';
                        return `ガチャ除外中: ${fatigued.map((p) => p.name).join('・')}`;
                      })()}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setExcludeFatigued((v) => !v)}
                    className={`px-2.5 py-1 rounded-lg text-[10px] font-black border transition shrink-0 ${
                      excludeFatigued
                        ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/50'
                        : 'bg-zinc-900 text-zinc-400 border-zinc-700'
                    }`}
                  >
                    {excludeFatigued ? 'ON' : 'OFF'}
                  </button>
                </div>
              </div>

              {/* 1. 部位ターゲット選択 */}
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold text-zinc-300 flex items-center gap-1.5">
                  <Sliders className="w-3.5 h-3.5 text-rose-500" />
                  1. ターゲット部位モード
                </span>
                <div className="flex items-center gap-1 bg-zinc-900 p-0.5 rounded-lg border border-zinc-800">
                  {[3, 4].map((cnt) => (
                    <button
                      key={cnt}
                      type="button"
                      onClick={() =>
                        setSavedState((prev) => ({ ...prev, menuCount: cnt }))
                      }
                      className={`px-2 py-0.5 rounded-md text-[11px] font-bold transition ${
                        (savedState.menuCount || 4) === cnt
                          ? 'bg-rose-600 text-white'
                          : 'text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      {cnt}種目
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                {[
                  {
                    id: 'push',
                    title: 'Push',
                    sub: '胸・肩前・三頭',
                    badge: '押す日'
                  },
                  {
                    id: 'pull',
                    title: 'Pull',
                    sub: '背中・二頭・肩後',
                    badge: '引く日'
                  },
                  {
                    id: 'all',
                    title: 'オールスター',
                    sub: '上半身まんべんなく',
                    badge: `全${exercisesMaster.length}種目`
                  }
                ].map((m) => {
                  const selected = gachaMode === m.id;
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setGachaMode(m.id)}
                      className={`flex flex-col items-start p-2 rounded-xl border text-left transition active:scale-95 ${
                        selected
                          ? 'bg-gradient-to-br from-rose-600/25 to-purple-700/20 border-rose-500 text-white shadow-lg shadow-rose-950/50'
                          : 'bg-zinc-900/80 border-zinc-800 text-zinc-400 hover:border-zinc-700'
                      }`}
                    >
                      <span
                        className={`text-[9px] font-extrabold px-1.5 py-0.5 rounded mb-1 ${
                          selected
                            ? 'bg-rose-600 text-white'
                            : 'bg-zinc-800 text-zinc-400'
                        }`}
                      >
                        {m.badge}
                      </span>
                      <span className="text-xs font-black text-zinc-100">
                        {m.title}
                      </span>
                      <span className="text-[9px] text-zinc-400 leading-tight mt-0.5">
                        {m.sub}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* 2. ギア選択（ダンベル・バーベルの混在を完全防止） */}
              <div className="pt-1 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold text-zinc-300 flex items-center gap-1.5">
                    <Dumbbell className="w-3.5 h-3.5 text-amber-400" />
                    2. 使用器具（ダンベル/バーベル混在防止）
                  </span>
                  <span className="text-[10px] text-zinc-400 font-semibold">
                    {gearFilter === 'all' ? '同日混在なし' : '器具固定'}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {[
                    { id: 'all', label: '🔄 おまかせ', desc: 'DB優先・同日混在を自動回避' },
                    { id: 'dumbbell', label: '🏋️ ダンベル（2.5〜24kg）', desc: 'BARWING可変式＋自重チューブ' },
                    { id: 'barbell', label: '⚡ バーベル（20kg固定）', desc: '4WD連結＋自重チューブ' },
                    { id: 'bodyweight_tube', label: '🧗 自重・チューブ', desc: '器具準備なしで即実行' }
                  ].map((g) => {
                    const isSelected = gearFilter === g.id;
                    return (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() => setGearFilter(g.id)}
                        className={`p-2 rounded-xl border text-left transition active:scale-95 flex flex-col justify-between ${
                          isSelected
                            ? 'bg-amber-500/20 border-amber-500/80 text-white shadow-md'
                            : 'bg-zinc-900/80 border-zinc-800 text-zinc-400 hover:border-zinc-700'
                        }`}
                      >
                        <span className={`text-[11px] font-black ${isSelected ? 'text-amber-300' : 'text-zinc-200'}`}>
                          {g.label}
                        </span>
                        <span className="text-[9px] text-zinc-400 mt-0.5 leading-tight">
                          {g.desc}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="pt-1 flex gap-2">
                <button
                  type="button"
                  disabled={isSpinning}
                  onClick={() => handleRollGacha(false)}
                  className="flex-1 py-3.5 px-4 rounded-xl bg-gradient-to-r from-rose-600 via-pink-600 to-purple-600 hover:from-rose-500 hover:to-purple-500 text-white font-black text-sm shadow-lg shadow-rose-600/30 active:scale-[0.98] transition flex items-center justify-center gap-2"
                >
                  <Sparkles className={`w-5 h-5 ${isSpinning ? 'animate-spin' : ''}`} />
                  {isSpinning
                    ? 'ガチャ抽選中...'
                    : todaysMenu.length > 0
                    ? '今日のメニューを再抽選'
                    : '今日のメニューを生成（1タップ）'}
                </button>

                {todaysMenu.length > 0 && !isSpinning && (
                  <button
                    type="button"
                    onClick={() => handleRollGacha(true)}
                    title="リロール（引き直し）"
                    className="px-3.5 py-3.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-zinc-200 border border-zinc-700 font-bold text-xs flex items-center gap-1 active:scale-95 transition shrink-0"
                  >
                    <RotateCcw className="w-4 h-4 text-rose-400" />
                    リロール
                  </button>
                )}
              </div>
            </div>

            {/* 資料厳選：部位集中フォーカスコース */}
            <div className="rounded-2xl bg-[#151520] border border-zinc-800/90 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold text-zinc-300 flex items-center gap-1.5">
                  <Target className="w-3.5 h-3.5 text-amber-400" />
                  または部位集中コースを1タップ選択
                </span>
                <span className="text-[10px] font-bold text-zinc-500">
                  ※種目数特化
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                {SPECIALIZED_COURSES.map((course) => {
                  const isSelected = activeCourseId === course.id;
                  return (
                    <button
                      key={course.id}
                      type="button"
                      disabled={isSpinning}
                      onClick={() => handleSelectCourse(course)}
                      className={`p-2.5 rounded-xl border text-left transition active:scale-95 flex flex-col justify-between ${
                        isSelected
                          ? `bg-gradient-to-br ${course.color} shadow-lg ring-1 ring-amber-400/50`
                          : 'bg-zinc-900/80 border-zinc-800 hover:border-zinc-700 text-zinc-300'
                      }`}
                    >
                      <div className="flex items-center justify-between w-full mb-1">
                        <span className="text-[10px] font-black px-1.5 py-0.5 rounded bg-zinc-800/90 text-amber-300 border border-zinc-700">
                          {course.badge}
                        </span>
                        {isSelected && (
                          <span className="text-[10px] font-extrabold text-amber-400 flex items-center gap-0.5">
                            ✓ 選択中
                          </span>
                        )}
                      </div>
                      <div className="text-xs font-black text-white">
                        {course.title}
                      </div>
                      <div className="text-[10px] text-zinc-400 leading-tight mt-0.5 truncate">
                        {course.subtitle}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 手動メニュー編成エントリーボタン */}
            <div className="pt-0.5">
              <button
                type="button"
                disabled={isSpinning}
                onClick={handleOpenManualBuilder}
                className="w-full py-3 px-4 rounded-xl bg-gradient-to-r from-zinc-900 to-zinc-800 hover:from-zinc-800 hover:to-zinc-700 border border-zinc-700 text-white font-bold text-xs flex items-center justify-center gap-2 transition shadow active:scale-98"
              >
                <Sliders className="w-4 h-4 text-rose-400" />
                🛠️ 自分でメニューをゼロから手動編成する
              </button>
            </div>

            {isSpinning && (
              <div className="space-y-2.5">
                {spinningPreview.map((ex, i) => (
                  <div
                    key={`${ex.id}-${i}`}
                    className="animate-slotSpin rounded-2xl bg-zinc-900/90 border border-rose-500/40 p-3.5 flex items-center justify-between"
                  >
                    <div>
                      <span className="text-[10px] font-bold text-rose-400">
                        SLOT #{i + 1}
                      </span>
                      <div className="text-sm font-black text-white">{ex.name}</div>
                      <div className="text-xs text-zinc-400">{ex.gear_setting}</div>
                    </div>
                    <div className="text-xs font-extrabold text-amber-300">
                      {ex.bench_angle}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {!isSpinning && todaysMenu.length > 0 && (
              <div className="space-y-3">
                <div className="flex items-center justify-between px-1">
                  <div className="text-xs font-black text-zinc-200 flex items-center gap-1.5">
                    <Zap className="w-4 h-4 text-amber-400 fill-amber-400" />
                    本日の確定メニュー（全{todaysMenu.length}種目）
                  </div>
                  <button
                    type="button"
                    onClick={() => startWorkout(0)}
                    className="text-xs font-extrabold text-rose-400 hover:text-rose-300 flex items-center gap-0.5"
                  >
                    すぐ開始 <ChevronRight className="w-4 h-4" />
                  </button>
                </div>

                {gachaNotice && (
                  <div className="px-3 py-1.5 rounded-xl bg-emerald-950/40 border border-emerald-500/30 text-[10px] font-bold text-emerald-300">
                    {gachaNotice}
                  </div>
                )}

                {todaysMenu.map((ex, idx) => {
                  const doneSets = completedSetsLog[ex.id] || 0;
                  const bodyPartId = detectBodyPart(ex);
                  const recStatus = recoveryMap[bodyPartId];

                  return (
                    <div
                      key={ex.id}
                      onClick={() => startWorkout(idx)}
                      className="group cursor-pointer rounded-2xl bg-[#151520] hover:bg-[#1B1B29] border border-zinc-800 hover:border-rose-500/50 p-3.5 transition shadow-md"
                    >
                      <div className="flex items-start justify-between gap-2.5">
                        <div className="flex items-start gap-2.5 flex-1 min-w-0">
                          <span className="w-7 h-7 rounded-lg bg-rose-600/20 border border-rose-500/40 text-rose-400 font-black text-xs flex items-center justify-center shrink-0 mt-0.5">
                            {idx + 1}
                          </span>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span
                                className={`text-[10px] font-black uppercase px-1.5 py-0.5 rounded ${
                                  ex.category === 'push'
                                    ? 'bg-rose-500/20 text-rose-300'
                                    : 'bg-sky-500/20 text-sky-300'
                                }`}
                              >
                                {ex.category.toUpperCase()}
                              </span>
                              {ex.rep_type === 'to_failure' ? (
                                <span className="text-[9px] font-black px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300 border border-rose-500/40">
                                  🔥 限界まで
                                </span>
                              ) : (
                                <span className="text-[9px] font-black px-1.5 py-0.5 rounded bg-blue-500/20 text-blue-300 border border-blue-500/40">
                                  🎯 回数指定
                                </span>
                              )}
                              <span className="text-[11px] font-bold text-zinc-400">
                                {ex.target}
                              </span>
                              {recStatus && (
                                <span
                                  className={`text-[9px] font-black px-1.5 py-0.5 rounded border ${
                                    recStatus.percent >= 100
                                      ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                                      : recStatus.hoursSince < 24
                                      ? 'bg-rose-500/15 text-rose-300 border-rose-500/30'
                                      : 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                                  }`}
                                >
                                  {recStatus.name}: {recStatus.badge}
                                </span>
                              )}
                            </div>
                            <h3 className="text-sm font-black text-white mt-1 group-hover:text-rose-300 transition leading-snug break-words">
                              {ex.name}
                            </h3>
                          </div>
                        </div>

                        <div className="text-right shrink-0 ml-2">
                          <span className="inline-block px-2 py-0.5 rounded-md bg-zinc-900 border border-zinc-700 text-[11px] font-extrabold text-zinc-200 whitespace-nowrap">
                            {ex.sets}セット × {ex.reps}
                          </span>
                          {doneSets > 0 && (
                            <div className="text-[10px] font-bold text-emerald-400 mt-1">
                              {doneSets}/{ex.sets} 完了
                            </div>
                          )}
                        </div>
                      </div>

                      {/* 器具情報 ＆ 種目カスタマイズアクション */}
                      <div className="mt-2.5 pt-2 border-t border-zinc-800/80 flex items-center justify-between gap-2 text-xs flex-wrap">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="px-2 py-0.5 rounded-md bg-amber-500/15 border border-amber-500/30 text-amber-300 font-bold">
                            📐 {ex.bench_angle}
                          </span>
                          <span className="px-2 py-0.5 rounded-md bg-zinc-900 border border-zinc-700 text-zinc-200 font-bold">
                            🏋️ {getDisplayGearSetting(ex)}
                          </span>
                        </div>

                        {/* 種目ごとの手動カスタマイズボタン群 */}
                        <div
                          className="flex items-center gap-1 shrink-0 ml-auto"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            title="設定・Rep・重量を編集"
                            onClick={() => setEditingExercise(ex)}
                            className="p-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-zinc-300 hover:text-white border border-zinc-800 transition"
                          >
                            <Edit3 className="w-3.5 h-3.5 text-rose-400" />
                          </button>
                          {idx > 0 && (
                            <button
                              type="button"
                              title="上へ移動"
                              onClick={() => handleMoveExercise(idx, -1)}
                              className="p-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-zinc-400 hover:text-white border border-zinc-800 transition"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {idx < todaysMenu.length - 1 && (
                            <button
                              type="button"
                              title="下へ移動"
                              onClick={() => handleMoveExercise(idx, 1)}
                              className="p-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-zinc-400 hover:text-white border border-zinc-800 transition"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            title="メニューから削除"
                            onClick={() => handleDeleteExercise(idx)}
                            className="p-1.5 rounded-lg bg-zinc-900 hover:bg-rose-950/60 text-zinc-400 hover:text-rose-400 border border-zinc-800 transition"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                      <p className="mt-1.5 text-[11px] text-zinc-400">
                        🔧 {ex.setup_detail}
                      </p>

                      {/* フォーム3ステップ解説アコーディオン */}
                      {ex.form_steps && (
                        <div className="mt-2 pt-2 border-t border-zinc-800/60" onClick={(e) => e.stopPropagation()}>
                          <button
                            type="button"
                            onClick={() => setExpandedFormId(expandedFormId === ex.id ? null : ex.id)}
                            className="w-full flex items-center justify-between text-[11px] font-bold text-amber-300 hover:text-amber-200 py-1.5 px-2.5 rounded-lg bg-amber-500/10 border border-amber-500/25 transition"
                          >
                            <span className="flex items-center gap-1.5">
                              📖 フォーム3ステップ解説（セットアップ・動作・収縮）
                            </span>
                            <span className="text-[10px] text-zinc-400 font-semibold">
                              {expandedFormId === ex.id ? '▲ 閉じる' : '▼ 展開する'}
                            </span>
                          </button>
                          {expandedFormId === ex.id && (
                            <div className="mt-2 p-2.5 rounded-xl bg-zinc-950/90 border border-zinc-800 space-y-2 text-xs">
                              <div className="flex items-start gap-2">
                                <span className="px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300 text-[10px] font-black shrink-0 border border-rose-500/30">
                                  1. 構え
                                </span>
                                <span className="text-zinc-300 leading-relaxed text-[11px]">
                                  {ex.form_steps.setup}
                                </span>
                              </div>
                              <div className="flex items-start gap-2">
                                <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[10px] font-black shrink-0 border border-amber-500/30">
                                  2. 動作
                                </span>
                                <span className="text-zinc-300 leading-relaxed text-[11px]">
                                  {ex.form_steps.execution}
                                </span>
                              </div>
                              <div className="flex items-start gap-2">
                                <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[10px] font-black shrink-0 border border-emerald-500/30">
                                  3. 収縮
                                </span>
                                <span className="text-zinc-300 leading-relaxed text-[11px]">
                                  {ex.form_steps.contraction}
                                </span>
                              </div>
                              <div className="mt-1.5 pt-2 border-t border-zinc-800/80 flex items-start gap-1.5 text-[11px] font-bold text-sky-300">
                                <span className="shrink-0">📈 進行目安:</span>
                                <span className="leading-relaxed">{PROGRESSION_RULE_TEXT}</span>
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}

                {/* 種目を手動で追加するボタン */}
                <button
                  type="button"
                  onClick={() => setShowAddPickerModal(true)}
                  className="w-full py-3 rounded-2xl bg-zinc-900/90 hover:bg-zinc-800 border border-dashed border-zinc-700 hover:border-rose-500/50 text-zinc-300 hover:text-white font-bold text-xs flex items-center justify-center gap-2 transition"
                >
                  <Plus className="w-4 h-4 text-rose-400" />
                  種目を手動で追加する（全{exercisesMaster.length}種目から選択）
                </button>

                <button
                  type="button"
                  onClick={() => startWorkout(0)}
                  className="w-full py-4 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-400 hover:to-teal-500 text-zinc-950 font-black text-base shadow-xl shadow-emerald-600/25 active:scale-[0.99] transition flex items-center justify-center gap-2"
                >
                  <Play className="w-5 h-5 fill-zinc-950" />
                  このメニューでトレーニング開始！
                </button>
              </div>
            )}

            {!isSpinning && todaysMenu.length === 0 && (
              <div className="rounded-2xl bg-[#151520]/70 border border-dashed border-zinc-800 p-6 text-center space-y-3">
                <p className="text-xs font-bold text-zinc-300">
                  「ガチャ生成」または「手動編成」でメニューをセット！
                </p>
                <p className="text-[11px] text-zinc-500 leading-relaxed">
                  保有器具（BARWING 24kg可変式ダンベル・4WD連結20kg固定バーベル・Readaeer 5色チューブ・インクラインベンチ・7in1懸垂スタンド）と過去のトレーニング実績に完全最適化。自由に追加・削除・編集も可能です。
                </p>
                <button
                  type="button"
                  onClick={handleOpenManualBuilder}
                  className="px-4 py-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-rose-400 border border-zinc-700 text-xs font-black inline-flex items-center gap-1.5 transition"
                >
                  <Plus className="w-4 h-4" />
                  自分で好きな種目を選んで開始
                </button>
              </div>
            )}
          </div>
        )}

        {/* ==================== ② ワークアウト実行画面（現場特化） ==================== */}
        {activeTab === 'workout' && (
          <div className="space-y-4">
            {todaysMenu.length === 0 ? (
              <div className="rounded-2xl bg-[#151520] border border-zinc-800 p-6 text-center space-y-3">
                <p className="text-sm font-bold text-zinc-300">
                  まだ今日のメニューが生成されていません
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab('home');
                    handleRollGacha(false);
                  }}
                  className="px-4 py-2.5 rounded-xl bg-rose-600 text-white text-xs font-black"
                >
                  ガチャを回して即スタート
                </button>
              </div>
            ) : workoutFinished ? (
              <div className="rounded-2xl bg-gradient-to-b from-[#1E1524] to-[#151520] border border-rose-500/50 p-5 text-center space-y-4 shadow-2xl">
                <div className="w-16 h-16 rounded-2xl bg-rose-600/20 border-2 border-rose-500 mx-auto flex items-center justify-center">
                  <Trophy className="w-9 h-9 text-amber-400" />
                </div>
                <div>
                  <span className="text-xs font-black uppercase tracking-widest text-rose-400">
                    WORKOUT COMPLETE!
                  </span>
                  <h2 className="text-xl font-black text-white mt-1">
                    本日の全セット完遂！
                  </h2>
                  <p className="text-xs text-zinc-300 mt-1">
                    カレンダーに達成スタンプを記録しました（累計 {totalDaysCount} 日達成🔥）
                  </p>
                </div>

                <div className="rounded-xl bg-zinc-950/80 border border-zinc-800 p-3 text-left space-y-2">
                  <div className="text-[11px] font-bold text-zinc-400">
                    達成メニュー内訳（実績）
                  </div>
                  {todaysMenu.map((ex) => {
                    const exRecords = actualRecordsLog[ex.id] || [];
                    return (
                      <div
                        key={ex.id}
                        className="py-1.5 border-b border-zinc-900 last:border-none space-y-1 text-xs"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-zinc-200">{ex.name}</span>
                          <span className="text-emerald-400 font-extrabold">
                            {ex.sets}セット完遂 ✓
                          </span>
                        </div>
                        {exRecords.length > 0 && (
                          <div className="flex flex-wrap gap-1 pt-0.5">
                            {exRecords.map((r, rIdx) => (
                              <span
                                key={rIdx}
                                className="px-1.5 py-0.5 rounded bg-zinc-900 border border-zinc-800 text-[10px] text-amber-300 font-semibold"
                              >
                                {r.set}S: <strong className="text-white">{r.reps}回</strong> ({r.weight})
                              </span>
                            ))}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setActiveTab('calendar')}
                    className="py-3 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-black text-xs flex items-center justify-center gap-1.5"
                  >
                    <CalendarIcon className="w-4 h-4" />
                    スタンプ帳を見る
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveTab('home')}
                    className="py-3 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-zinc-200 font-bold text-xs"
                  >
                    ホームへ戻る
                  </button>
                </div>
              </div>
            ) : (
              currentExercise && (
                <>
                  {/* 種目ステップインジケーター（横はみ出し完全防止・均等グリッド） */}
                  <div
                    className="grid gap-1.5 w-full"
                    style={{
                      gridTemplateColumns: `repeat(${todaysMenu.length}, minmax(0, 1fr))`
                    }}
                  >
                    {todaysMenu.map((ex, idx) => {
                      const active = idx === currentExIndex;
                      const done = idx < currentExIndex;
                      return (
                        <button
                          key={ex.id}
                          type="button"
                          onClick={() => {
                            setIsInterval(false);
                            setCurrentExIndex(idx);
                            setCurrentSet(1);
                          }}
                          className={`min-w-0 overflow-hidden py-1.5 px-1.5 rounded-xl border text-center transition ${
                            active
                              ? 'bg-rose-600/25 border-rose-500 text-white font-black'
                              : done
                              ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300 font-bold'
                              : 'bg-zinc-900 border-zinc-800 text-zinc-500 font-semibold'
                          }`}
                        >
                          <div className="text-[10px] leading-tight">
                            種目 {idx + 1}/{todaysMenu.length}
                          </div>
                          <div className="text-[11px] truncate w-full mt-0.5">
                            {ex.name}
                          </div>
                        </button>
                      );
                    })}
                  </div>

                  {/* 現在実行中の種目ヘッダーカード */}
                  <div className="rounded-2xl bg-[#151520] border border-zinc-800 p-4 space-y-3 shadow-lg">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-500/20 text-rose-300 text-[11px] font-extrabold">
                            🎯 {currentExercise.target}
                          </span>
                          {currentExercise.rep_type === 'to_failure' ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-rose-600/30 text-rose-300 text-[10px] font-black border border-rose-500/50">
                              🔥 限界まで追い込み
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-blue-600/30 text-blue-300 text-[10px] font-black border border-blue-500/50">
                              🎯 目標回数重視
                            </span>
                          )}
                        </div>
                        <h2 className="text-lg font-black text-white mt-1 leading-snug break-words">
                          {currentExercise.name}
                        </h2>
                      </div>
                      <div className="text-right shrink-0 bg-zinc-900 border border-zinc-700 rounded-xl px-3 py-1.5 ml-2">
                        <div className="text-[10px] text-zinc-400 font-bold">
                          現在セット
                        </div>
                        <div className="text-lg font-black text-rose-400 leading-none">
                          {currentSet}{' '}
                          <span className="text-xs text-zinc-400">
                            / {currentExercise.sets}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div className="rounded-xl bg-zinc-900/90 border border-zinc-800 px-3 py-2 flex items-center justify-between">
                        <span className="text-xs text-zinc-400 font-bold">目標回数</span>
                        <span className="text-sm font-black text-emerald-400">
                          {currentExercise.reps}
                        </span>
                      </div>
                      <div className="rounded-xl bg-zinc-900/90 border border-zinc-800 px-3 py-2 flex items-center justify-between">
                        <span className="text-xs text-zinc-400 font-bold">休憩設定</span>
                        <span className="text-sm font-black text-sky-400">
                          {currentExercise.interval_sec}秒
                        </span>
                      </div>
                    </div>

                    <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 p-2.5 text-xs font-bold text-amber-200 leading-relaxed">
                      💡 フォーム極意：{currentExercise.tips}
                    </div>

                    {/* 3ステップ・実践フォーム手順 */}
                    {currentExercise.form_steps && (
                      <div className="rounded-xl bg-zinc-950/80 border border-zinc-800 p-3 space-y-2 text-xs">
                        <div className="text-[11px] font-black text-amber-300 flex items-center gap-1.5 pb-1 border-b border-zinc-800/80">
                          📖 3ステップ・実践フォーム手順
                        </div>
                        <div className="space-y-1.5 pt-0.5">
                          <div className="flex items-start gap-2">
                            <span className="px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-300 text-[10px] font-black shrink-0 border border-rose-500/30">
                              ① 構え
                            </span>
                            <span className="text-zinc-300 leading-relaxed text-[11px]">
                              {currentExercise.form_steps.setup}
                            </span>
                          </div>
                          <div className="flex items-start gap-2">
                            <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[10px] font-black shrink-0 border border-amber-500/30">
                              ② 動作
                            </span>
                            <span className="text-zinc-300 leading-relaxed text-[11px]">
                              {currentExercise.form_steps.execution}
                            </span>
                          </div>
                          <div className="flex items-start gap-2">
                            <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[10px] font-black shrink-0 border border-emerald-500/30">
                              ③ 収縮
                            </span>
                            <span className="text-zinc-300 leading-relaxed text-[11px]">
                              {currentExercise.form_steps.contraction}
                            </span>
                          </div>
                        </div>
                      </div>
                    )}

                    {/* 進行ルール（ダブルプログレッション目安） */}
                    <div className="rounded-xl bg-sky-500/10 border border-sky-500/30 px-3 py-2 text-[11px] font-bold text-sky-200 leading-relaxed flex items-start gap-1.5">
                      <span className="shrink-0">📈 進行目安：</span>
                      <span>{PROGRESSION_RULE_TEXT}</span>
                    </div>
                  </div>

                  {/* 現場特化：器具セッティングUIカード */}
                  <GearVisualizer
                    exercise={currentExercise}
                    currentWeightKg={getEffectiveDbWeight(currentExercise)}
                  />

                  {/* 今回セットの実績入力カード（レップ数・重量） */}
                  {!isInterval && (
                    <div className="rounded-2xl bg-[#151520] border border-rose-500/40 p-4 space-y-3 shadow-lg">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-black text-white flex items-center gap-1.5">
                          <Target className="w-4 h-4 text-rose-400" />
                          第{currentSet}セットの実績入力
                        </span>
                        <span className="text-[11px] font-bold text-zinc-400">
                          目標: <strong className="text-emerald-400">{currentExercise.reps}</strong>
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        {/* 実績回数（レップ数）コントローラー */}
                        <div className="rounded-xl bg-zinc-950/80 border border-zinc-800 p-2.5 space-y-1.5">
                          <div className="text-[10px] font-bold text-zinc-400">実績回数 (Reps)</div>
                          <div className="flex items-center justify-between gap-1">
                            <button
                              type="button"
                              onClick={() => setInputReps((r) => Math.max(1, r - 1))}
                              className="w-8 h-8 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-white font-black flex items-center justify-center active:scale-95 transition"
                            >
                              <Minus className="w-4 h-4" />
                            </button>
                            <div className="flex-1 text-center">
                              <input
                                type="number"
                                value={inputReps}
                                onChange={(e) => setInputReps(Math.max(0, parseInt(e.target.value) || 0))}
                                className="w-14 text-center font-black text-2xl text-emerald-400 bg-transparent focus:outline-none"
                              />
                              <span className="text-xs text-zinc-400 ml-0.5">回</span>
                            </div>
                            <button
                              type="button"
                              onClick={() => setInputReps((r) => r + 1)}
                              className="w-8 h-8 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-white font-black flex items-center justify-center active:scale-95 transition"
                            >
                              <Plus className="w-4 h-4" />
                            </button>
                          </div>
                        </div>

                        {/* 実績重量・負荷コントローラー（ダンベル種目は15ステップ選択・個別保持） */}
                        <div className="rounded-xl bg-zinc-950/80 border border-zinc-800 p-2.5 space-y-1.5">
                          <div className="text-[10px] font-bold text-zinc-400">
                            {currentExercise.gear_type === 'dumbbell'
                              ? '重量ステップ (片手)'
                              : '使用重量・負荷'}
                          </div>
                          {currentExercise.gear_type === 'dumbbell' ? (() => {
                            const curKg = getEffectiveDbWeight(currentExercise);
                            const stepIdx = Math.max(0, DUMBBELL_STEPS.indexOf(curKg));
                            const selectStep = (nextKg) => {
                              setInputWeight(`${nextKg}kg`);
                              handleUpdateExerciseWeight(currentExercise.id, nextKg);
                            };
                            return (
                              <div className="space-y-1.5">
                                <div className="flex items-center justify-between gap-1">
                                  <button
                                    type="button"
                                    disabled={stepIdx <= 0}
                                    onClick={() => {
                                      if (stepIdx > 0) selectStep(DUMBBELL_STEPS[stepIdx - 1]);
                                    }}
                                    className="w-7 h-8 rounded-lg bg-zinc-800 hover:bg-zinc-700 disabled:opacity-35 text-white font-black flex items-center justify-center active:scale-95 transition shrink-0"
                                  >
                                    <Minus className="w-3.5 h-3.5" />
                                  </button>
                                  <select
                                    value={curKg}
                                    onChange={(e) => selectStep(parseFloat(e.target.value))}
                                    className="flex-1 min-w-0 text-center font-black text-base text-amber-300 bg-zinc-900 border border-zinc-700 rounded-lg py-1 focus:border-amber-400 focus:outline-none"
                                  >
                                    {DUMBBELL_STEPS.map((kg) => (
                                      <option key={kg} value={kg} className="bg-zinc-900 text-white">
                                        {kg}kg
                                      </option>
                                    ))}
                                  </select>
                                  <button
                                    type="button"
                                    disabled={stepIdx >= DUMBBELL_STEPS.length - 1}
                                    onClick={() => {
                                      if (stepIdx < DUMBBELL_STEPS.length - 1) {
                                        selectStep(DUMBBELL_STEPS[stepIdx + 1]);
                                      }
                                    }}
                                    className="w-7 h-8 rounded-lg bg-zinc-800 hover:bg-zinc-700 disabled:opacity-35 text-white font-black flex items-center justify-center active:scale-95 transition shrink-0"
                                  >
                                    <Plus className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                                <div className="text-[9px] text-center text-zinc-400 font-semibold">
                                  Step {stepIdx + 1}/15（種目ごとに自動保存）
                                </div>
                              </div>
                            );
                          })() : (
                            <>
                              <div className="flex items-center justify-between">
                                <input
                                  type="text"
                                  value={inputWeight}
                                  onChange={(e) => setInputWeight(e.target.value)}
                                  className="w-full text-center font-black text-sm text-amber-300 bg-transparent border-b border-zinc-700 pb-0.5 focus:border-amber-400 focus:outline-none"
                                  placeholder="例: 20.0kg"
                                />
                              </div>
                              <div className="flex items-center justify-center gap-1 flex-wrap pt-0.5">
                                {['20.0kg', '自重', 'チューブ'].map((preset) => (
                                  <button
                                    key={preset}
                                    type="button"
                                    onClick={() => setInputWeight(preset)}
                                    className={`px-1.5 py-0.5 rounded text-[9px] font-bold border transition ${
                                      inputWeight === preset
                                        ? 'bg-amber-500/20 text-amber-300 border-amber-500/40'
                                        : 'bg-zinc-900 text-zinc-400 border-zinc-800 hover:text-zinc-200'
                                    }`}
                                  >
                                    {preset}
                                  </button>
                                ))}
                              </div>
                            </>
                          )}
                        </div>
                      </div>

                      {/* 完了済みセットの実績バッジ一覧 */}
                      {actualRecordsLog[currentExercise.id]?.length > 0 && (
                        <div className="pt-2 border-t border-zinc-800/80 flex items-center gap-2 flex-wrap text-xs">
                          <span className="text-[10px] font-bold text-zinc-400">完了履歴:</span>
                          {actualRecordsLog[currentExercise.id].map((rec, rIdx) => (
                            <span
                              key={rIdx}
                              className="px-2 py-0.5 rounded-md bg-zinc-900 border border-emerald-500/40 text-[11px] font-bold text-emerald-300"
                            >
                              第{rec.set}S: <strong>{rec.reps}回</strong> ({rec.weight}) ✓
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* インターバル中：自動カウントダウンタイマーUI / 動作中：1タップセット完了ボタン */}
                  {isInterval ? (
                    <div className="rounded-2xl bg-gradient-to-b from-rose-950/60 to-[#151520] border-2 border-rose-500 p-4 space-y-3 shadow-2xl">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-black text-rose-300 flex items-center gap-1.5">
                          ⏱️ 自動インターバルタイマー稼働中
                        </span>
                        <span className="text-[11px] font-bold text-zinc-400">
                          完全無音・0秒時バイブ通知（音楽保護）
                        </span>
                      </div>

                      <div className="text-center py-2">
                        <div
                          className={`text-5xl font-black tabular-nums tracking-tight ${
                            intervalSecLeft <= 10
                              ? 'text-rose-400 animate-pulse'
                              : 'text-white'
                          }`}
                        >
                          {intervalSecLeft}
                          <span className="text-lg font-bold text-zinc-400 ml-1">
                            秒
                          </span>
                        </div>
                        <div className="w-full h-2.5 bg-zinc-900 rounded-full overflow-hidden mt-3 border border-zinc-800">
                          <div
                            className="h-full bg-gradient-to-r from-rose-500 to-amber-400 transition-all duration-500"
                            style={{
                              width: `${Math.max(
                                0,
                                Math.min(100, (intervalSecLeft / intervalTotalSec) * 100)
                              )}%`
                            }}
                          />
                        </div>
                      </div>

                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => setIntervalSecLeft((s) => s + 15)}
                          className="px-3.5 py-2.5 rounded-xl bg-zinc-900 hover:bg-zinc-800 border border-zinc-700 text-xs font-bold text-zinc-200 flex items-center gap-1"
                        >
                          <Plus className="w-3.5 h-3.5" /> 15秒延長
                        </button>
                        <button
                          type="button"
                          onClick={handleAdvanceAfterInterval}
                          className="flex-1 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-black text-xs flex items-center justify-center gap-1.5 shadow-lg"
                        >
                          <SkipForward className="w-4 h-4" />
                          休憩をスキップして次セットへ
                        </button>
                      </div>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={handleCompleteSet}
                      className="w-full py-5 rounded-2xl bg-gradient-to-r from-rose-600 via-pink-600 to-purple-600 hover:from-rose-500 hover:to-purple-500 text-white font-black text-lg shadow-xl shadow-rose-600/30 active:scale-[0.98] transition flex flex-col items-center justify-center gap-1"
                    >
                      <div className="flex items-center gap-2">
                        <CheckCircle2 className="w-6 h-6" />
                        第{currentSet}セット完了！（{currentSet}/{currentExercise.sets}）
                      </div>
                      <div className="text-xs text-rose-100 font-extrabold opacity-90">
                        実績記録：{inputReps}回 ({inputWeight}) で記録する
                      </div>
                    </button>
                  )}
                </>
              )
            )}
          </div>
        )}

        {/* ==================== ③ カレンダー・継続記録 ==================== */}
        {activeTab === 'calendar' && (
          <div className="space-y-4">
            {/* ストリーク統計＆クラウド同期バー */}
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-2xl bg-[#151520] border border-zinc-800 p-3.5 flex items-center gap-3">
                <div className="w-11 h-11 rounded-xl bg-orange-500/20 border border-orange-500/40 flex items-center justify-center shrink-0">
                  <Flame className="w-6 h-6 text-orange-500 fill-orange-500" />
                </div>
                <div>
                  <div className="text-[11px] font-bold text-zinc-400">
                    現在の連続ストリーク
                  </div>
                  <div className="text-xl font-black text-white">
                    {streakCount} <span className="text-xs text-zinc-400">日連続</span>
                  </div>
                </div>
              </div>

              <div className="rounded-2xl bg-[#151520] border border-zinc-800 p-3.5 flex items-center gap-3">
                <div className="w-11 h-11 rounded-xl bg-rose-500/20 border border-rose-500/40 flex items-center justify-center shrink-0">
                  <Trophy className="w-6 h-6 text-rose-400" />
                </div>
                <div>
                  <div className="text-[11px] font-bold text-zinc-400">
                    累計ワークアウト日数
                  </div>
                  <div className="text-xl font-black text-white">
                    {totalDaysCount} <span className="text-xs text-zinc-400">日達成</span>
                  </div>
                </div>
              </div>
            </div>

            {/* PC・スマホ間クラウド履歴同期カード */}
            <div className="rounded-2xl bg-[#151520] border border-sky-500/30 p-3.5 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-xs font-black text-sky-300 flex items-center gap-1.5">
                  <Cloud className="w-4 h-4" />
                  クラウド履歴同期（GitHub Gist / Cloudflare KV）
                </div>
                <div className="text-[10px] text-zinc-400 mt-0.5 truncate">
                  {savedState.lastSyncedAt
                    ? `最終同期: ${new Date(savedState.lastSyncedAt).toLocaleString('ja-JP')}`
                    : 'PCとスマホでトレーニング履歴・種目JSONを共有できます'}
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSyncStatusMsg('');
                  setShowSyncModal(true);
                }}
                className="px-3 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-black shrink-0"
              >
                同期設定
              </button>
            </div>

            {/* カレンダー本体（達成日にニアのスタンプ表示） */}
            <div className="rounded-2xl bg-[#151520] border border-zinc-800 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() =>
                    setCalendarMonth(
                      new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() - 1, 1)
                    )
                  }
                  className="p-1.5 rounded-lg bg-zinc-900 border border-zinc-800 text-zinc-300"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <div className="text-sm font-black text-white">
                  {calendarMonth.getFullYear()}年 {calendarMonth.getMonth() + 1}月
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setCalendarMonth(
                      new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + 1, 1)
                    )
                  }
                  className="p-1.5 rounded-lg bg-zinc-900 border border-zinc-800 text-zinc-300"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-bold text-zinc-500">
                {['日', '月', '火', '水', '木', '金', '土'].map((w) => (
                  <div key={w} className="py-1">
                    {w}
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-7 gap-1.5">
                {calendarDays.map((cell, idx) => {
                  if (!cell) {
                    return <div key={`empty-${idx}`} className="h-12" />;
                  }
                  const record = savedState.history?.[cell.dateKey];
                  const isSelected = selectedDateKey === cell.dateKey;
                  const isToday = cell.dateKey === getDateKey();

                  return (
                    <button
                      key={cell.dateKey}
                      type="button"
                      onClick={() => setSelectedDateKey(cell.dateKey)}
                      className={`relative h-12 rounded-xl border flex flex-col items-center justify-between p-1 transition ${
                        isSelected
                          ? 'border-rose-500 bg-rose-600/20'
                          : record
                          ? 'border-rose-500/40 bg-zinc-900'
                          : 'border-zinc-800/80 bg-zinc-950/60'
                      }`}
                    >
                      <span
                        className={`text-[10px] font-bold leading-none ${
                          isToday ? 'text-rose-400 font-black' : 'text-zinc-400'
                        }`}
                      >
                        {cell.day}
                      </span>

                      {record ? (
                        <div className="w-6 h-6 rounded-full bg-gradient-to-br from-rose-500 to-purple-600 flex items-center justify-center shadow">
                          <CheckCircle2 className="w-3.5 h-3.5 text-white" />
                        </div>
                      ) : (
                        <span className="text-[9px] text-zinc-700">-</span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 選択した日のトレーニング履歴詳細 */}
            <div className="rounded-2xl bg-[#151520] border border-zinc-800 p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-black text-zinc-200">
                  📅 {selectedDateKey} の記録
                </span>
                {!todayCompleted && selectedDateKey === getDateKey() && (
                  <button
                    type="button"
                    onClick={() => {
                      const todayKey = getDateKey();
                      const nextHistory = {
                        ...(savedState.history || {}),
                        [todayKey]: {
                          completedAt: new Date().toISOString(),
                          mode: gachaMode,
                          exercises:
                            todaysMenu.length > 0
                              ? todaysMenu
                              : defaultExercises.slice(0, 3),
                          totalSets: 9
                        }
                      };
                      setSavedState((prev) => ({
                        ...prev,
                        history: nextHistory
                      }));
                      if (isCloudConfigured) {
                        handleCloudPush(nextHistory, true);
                      }
                      soundManager.playWorkoutComplete();
                    }}
                    className="text-[11px] font-extrabold px-2.5 py-1 rounded-lg bg-rose-600/20 text-rose-300 border border-rose-500/40"
                  >
                    ＋ 今日のスタンプを押す
                  </button>
                )}
              </div>

              {savedState.history?.[selectedDateKey] ? (
                <div className="space-y-2">
                  {savedState.history[selectedDateKey].exercises?.map((ex, i) => (
                    <div
                      key={i}
                      className="text-xs bg-zinc-900/90 border border-zinc-800 rounded-xl p-3 space-y-2"
                    >
                      <div className="flex items-center justify-between">
                        <div>
                          <div className="font-black text-white">{ex.name}</div>
                          <div className="text-[11px] text-zinc-400">
                            {ex.gear_setting}
                          </div>
                        </div>
                        <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-bold text-[11px] shrink-0">
                          {ex.sets}セット完了
                        </span>
                      </div>
                      {Array.isArray(ex.records) && ex.records.length > 0 && (
                        <div className="pt-2 border-t border-zinc-800/80 flex flex-wrap gap-1.5">
                          {ex.records.map((r, rIdx) => (
                            <span
                              key={rIdx}
                              className="px-2 py-0.5 rounded-md bg-zinc-950 border border-zinc-700/80 text-[10px] font-bold text-amber-300"
                            >
                              第{r.set || rIdx + 1}S: <strong className="text-white">{r.reps}回</strong> ({r.weight})
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-zinc-500 py-2">
                  この日の完了記録はまだありません。
                </p>
              )}
            </div>
          </div>
        )}

        {/* ==================== ④ 保有ギア仕様＆種目マスターJSON管理 ==================== */}
        {activeTab === 'gear' && (
          <div className="space-y-4">
            <div className="rounded-2xl bg-[#151520] border border-rose-500/40 p-4 flex items-center justify-between gap-3">
              <div>
                <h3 className="text-xs font-black text-white flex items-center gap-1.5">
                  <FileJson className="w-4 h-4 text-rose-400" />
                  種目マスターデータ（JSON）カスタマイズ
                </h3>
                <p className="text-[11px] text-zinc-400 mt-0.5">
                  現在 {exercisesMaster.length} 種目登録中。重量やレップ数、新規種目を自由に編集できます。
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setJsonDraft(JSON.stringify(exercisesMaster, null, 2));
                  setJsonError('');
                  setShowJsonModal(true);
                }}
                className="px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-black shrink-0"
              >
                JSONを編集
              </button>
            </div>

            <div className="rounded-2xl bg-[#151520] border border-zinc-800 p-4 space-y-3">
              <div>
                <h3 className="text-sm font-black text-white">
                  ① BARWING 可変式ダンベル（2.5〜24kg × 2）全15段階刻み表
                </h3>
                <p className="text-[11px] text-zinc-400">
                  片手ダイヤル式メイン機材（種目ごとに個別重量を自動保持）
                </p>
              </div>
              <div className="grid grid-cols-5 gap-1.5">
                {DUMBBELL_PRESETS.map((d) => (
                  <div
                    key={d.kg}
                    className="rounded-xl bg-zinc-900 border border-zinc-800 p-2 text-center"
                  >
                    <div
                      className={`text-xs font-black text-white rounded px-1 py-0.5 bg-gradient-to-r ${d.color}`}
                    >
                      {d.kg}kg
                    </div>
                    <div className="text-[9px] text-zinc-400 font-bold mt-1">
                      Step {d.step}
                    </div>
                  </div>
                ))}
              </div>
              <div className="rounded-xl bg-purple-950/30 border border-purple-500/30 p-3 space-y-1">
                <div className="text-xs font-black text-purple-300">
                  ⚡ 4WD 連結バーベル（総重量 20.0kg 固定）
                </div>
                <p className="text-[11px] text-zinc-300 leading-relaxed">
                  旧4WDダンベルセットを連結バーで固定運用。主な用途はヒップスラスト専任（その他バーベル種目はサブ扱い）。
                </p>
              </div>
            </div>

            <div className="rounded-2xl bg-[#151520] border border-zinc-800 p-4 space-y-3">
              <h3 className="text-sm font-black text-white">
                ② Readaeer レジスタンスチューブ（5段階）
              </h3>
              <div className="space-y-1.5">
                {TUBE_PRESETS.map((t) => (
                  <div
                    key={t.id}
                    className="flex items-center justify-between rounded-xl bg-zinc-900 border border-zinc-800 px-3 py-2 text-xs"
                  >
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full font-extrabold border ${t.badgeClass}`}
                    >
                      {t.emoji} {t.name} ({t.lbs} / {t.kg})
                    </span>
                    <span className="text-[11px] font-bold text-zinc-300">
                      {t.usage}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* チューブ2本重ねハイパワー組み合わせ */}
            <div className="rounded-2xl bg-[#151520] border border-amber-500/30 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-black text-amber-300 flex items-center gap-1.5">
                  ⚡ チューブ2本重ね（束ね持ち・2本連結）ハイパワー設定
                </h3>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/40">
                  最大41kg
                </span>
              </div>
              <p className="text-[11px] text-zinc-400">
                2本を束ねてハンドルを通すか、カラビナ連結でジムのマシンと同等〜それ以上の高負荷を実現！
              </p>
              <div className="space-y-1.5">
                {COMBINED_TUBE_PRESETS.map((c, i) => (
                  <div
                    key={i}
                    className="flex items-center justify-between rounded-xl bg-zinc-900/90 border border-zinc-800 px-3 py-2 text-xs"
                  >
                    <span className="inline-flex items-center gap-1.5 font-black text-white">
                      <span>{c.emoji}</span>
                      <span>{c.name}</span>
                      <span className="text-amber-400 text-[11px]">({c.kg} / {c.lbs})</span>
                    </span>
                    <span className="text-[11px] font-bold text-zinc-300">
                      {c.usage}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-2xl bg-[#151520] border border-zinc-800 p-4 space-y-3">
              <h3 className="text-sm font-black text-white">
                ③④ 保有ハードウェア実機リファレンス
              </h3>
              <div className="grid grid-cols-2 gap-2.5">
                {HARDWARE_GALLERY.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-xl bg-zinc-900 border border-zinc-800 overflow-hidden flex flex-col"
                  >
                    <div className="h-36 bg-white flex items-center justify-center p-1">
                      <img
                        src={item.image}
                        alt={item.title}
                        className="max-h-full max-w-full object-contain"
                      />
                    </div>
                    <div className="p-2.5">
                      <div className="text-xs font-black text-white leading-snug">
                        {item.title}
                      </div>
                      <div className="text-[10px] text-zinc-400 mt-0.5">
                        {item.sub}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </main>

      {/* クラウド履歴同期モーダル（GitHub Gist / Cloudflare KV / JSONファイル入出力） */}
      {showSyncModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-[#151520] border border-zinc-700 p-4 space-y-3.5 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-black text-white flex items-center gap-1.5">
                <Cloud className="w-4 h-4 text-sky-400" />
                クラウド履歴同期（PC ⇄ スマホ）
              </h3>
              <button
                type="button"
                onClick={() => setShowSyncModal(false)}
                className="p-1 rounded-lg bg-zinc-800 text-zinc-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* 同期プロバイダー選択 */}
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() =>
                  setSavedState((p) => ({ ...p, syncProvider: 'gist' }))
                }
                className={`py-2 px-3 rounded-xl border text-xs font-black transition ${
                  savedState.syncProvider === 'gist'
                    ? 'bg-sky-600/20 border-sky-500 text-white'
                    : 'bg-zinc-900 border-zinc-800 text-zinc-400'
                }`}
              >
                GitHub Gist 同期
                <div className="text-[10px] font-normal text-zinc-400">
                  GitHub / CF Pages 両対応
                </div>
              </button>
              <button
                type="button"
                onClick={() =>
                  setSavedState((p) => ({ ...p, syncProvider: 'cf_kv' }))
                }
                className={`py-2 px-3 rounded-xl border text-xs font-black transition ${
                  savedState.syncProvider === 'cf_kv'
                    ? 'bg-sky-600/20 border-sky-500 text-white'
                    : 'bg-zinc-900 border-zinc-800 text-zinc-400'
                }`}
              >
                Cloudflare KV 同期
                <div className="text-[10px] font-normal text-zinc-400">
                  CF Pages Functions用
                </div>
              </button>
            </div>

            {savedState.syncProvider === 'gist' ? (
              <div className="space-y-2.5">
                <div>
                  <label className="block text-[11px] font-bold text-zinc-300 mb-1">
                    GitHub Personal Access Token (`gist` スコープ権限)
                  </label>
                  <input
                    type="password"
                    placeholder="ghp_xxxxxxxxxxxxxxxxxxxx"
                    value={savedState.githubToken || ''}
                    onChange={(e) =>
                      setSavedState((p) => ({ ...p, githubToken: e.target.value }))
                    }
                    className="w-full rounded-xl bg-zinc-950 border border-zinc-800 px-3 py-2 text-xs text-white focus:outline-none focus:border-sky-500"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-zinc-300 mb-1">
                    Gist ID（初回は空欄のままでOK → 保存時に自動発行）
                  </label>
                  <input
                    type="text"
                    placeholder="自動発行されたGist IDをスマホ側にも入力"
                    value={savedState.gistId || ''}
                    onChange={(e) =>
                      setSavedState((p) => ({ ...p, gistId: e.target.value }))
                    }
                    className="w-full rounded-xl bg-zinc-950 border border-zinc-800 px-3 py-2 text-xs text-emerald-300 font-mono focus:outline-none focus:border-sky-500"
                  />
                </div>
              </div>
            ) : (
              <div>
                <label className="block text-[11px] font-bold text-zinc-300 mb-1">
                  同期用シークレットキー（PCとスマホで同じ合言葉を入力）
                </label>
                <input
                  type="password"
                  placeholder="例: nia-secret-key-2026"
                  value={savedState.cfSyncKey || ''}
                  onChange={(e) =>
                    setSavedState((p) => ({ ...p, cfSyncKey: e.target.value }))
                  }
                  className="w-full rounded-xl bg-zinc-950 border border-zinc-800 px-3 py-2 text-xs text-white focus:outline-none focus:border-sky-500"
                />
              </div>
            )}

            {/* Push / Pull 実行ボタン */}
            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                disabled={syncBusy}
                onClick={() => handleCloudPush(null, false)}
                className="py-2.5 px-3 rounded-xl bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white text-xs font-black flex items-center justify-center gap-1.5"
              >
                <UploadCloud className="w-4 h-4" />
                クラウドへ保存
              </button>
              <button
                type="button"
                disabled={syncBusy}
                onClick={handleCloudPull}
                className="py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-black flex items-center justify-center gap-1.5"
              >
                <DownloadCloud className="w-4 h-4" />
                クラウドから取得
              </button>
            </div>

            {syncStatusMsg && (
              <div className="rounded-xl bg-zinc-950 border border-zinc-800 p-2.5 text-xs font-bold text-zinc-200 break-all">
                {syncStatusMsg}
              </div>
            )}

            {/* ローカルJSONバックアップ入出力 */}
            <div className="pt-2 border-t border-zinc-800 flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold text-zinc-400">
                JSONファイル直接バックアップ:
              </span>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={handleExportBackupFile}
                  className="px-2.5 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-[11px] font-bold flex items-center gap-1"
                >
                  <Download className="w-3.5 h-3.5" /> 書き出し
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="px-2.5 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-[11px] font-bold flex items-center gap-1"
                >
                  <Upload className="w-3.5 h-3.5" /> 読み込み
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="application/json"
                  onChange={handleImportBackupFile}
                  className="hidden"
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ==================== ⑤ データ分析（回復ステータス・部位バランス・成長推移） ==================== */}
      {activeTab === 'stats' && (
        <StatsAnalytics
          history={savedState.history}
          exercisesMaster={exercisesMaster}
        />
      )}

      {/* JSONマスターデータ編集モーダル */}
      {showJsonModal && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-[#151520] border border-zinc-700 p-4 space-y-3 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-black text-white flex items-center gap-1.5">
                <FileJson className="w-4 h-4 text-rose-400" />
                種目マスターデータ（JSON）編集
              </h3>
              <button
                type="button"
                onClick={() => setShowJsonModal(false)}
                className="p-1 rounded-lg bg-zinc-800 text-zinc-400 hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <textarea
              value={jsonDraft}
              onChange={(e) => setJsonDraft(e.target.value)}
              rows={12}
              className="w-full rounded-xl bg-zinc-950 border border-zinc-800 p-3 font-mono text-xs text-emerald-300 focus:outline-none focus:border-rose-500"
            />
            {jsonError && (
              <p className="text-xs font-bold text-rose-400">{jsonError}</p>
            )}
            <div className="flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  setSavedState((prev) => ({ ...prev, customExercises: null }));
                  setShowJsonModal(false);
                }}
                className="px-3 py-2 rounded-xl bg-zinc-800 text-zinc-300 text-xs font-bold"
              >
                初期JSONに戻す
              </button>
              <button
                type="button"
                onClick={() => {
                  try {
                    const parsed = JSON.parse(jsonDraft);
                    if (!Array.isArray(parsed) || parsed.length === 0) {
                      setJsonError('配列形式のJSONを入力してください');
                      return;
                    }
                    setSavedState((prev) => ({
                      ...prev,
                      customExercises: parsed
                    }));
                    setShowJsonModal(false);
                  } catch (err) {
                    setJsonError(`JSON構文エラー: ${err.message}`);
                  }
                }}
                className="px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-black"
              >
                保存して反映
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 種目設定カスタマイズモーダル */}
      <EditExerciseModal
        isOpen={Boolean(editingExercise)}
        onClose={() => setEditingExercise(null)}
        exercise={editingExercise}
        currentWeightKg={editingExercise ? getEffectiveDbWeight(editingExercise) : null}
        onSave={handleSaveEditedExercise}
      />

      {/* 種目追加ピッカーモーダル */}
      <AddExercisePickerModal
        isOpen={showAddPickerModal}
        onClose={() => setShowAddPickerModal(false)}
        exercisesMaster={exercisesMaster}
        alreadySelectedIds={todaysMenu.map((m) => m.id)}
        onSelectExercises={handleAddPickedExercises}
      />

      {/* ボトムナビゲーションバー（親指1タップ操作・下部セーフエリア保護） */}
      <nav
        className="fixed bottom-0 inset-x-0 z-30 max-w-md mx-auto backdrop-blur-xl bg-[#0B0B10]/95 border-t border-zinc-800/90 px-2 grid grid-cols-5 gap-1"
        style={{
          paddingTop: '8px',
          paddingBottom: 'max(env(safe-area-inset-bottom, 0px), 8px)'
        }}
      >
        {[
          { id: 'home', label: 'ホーム/編成', icon: Sparkles },
          { id: 'workout', label: '実践トレ', icon: Dumbbell },
          { id: 'calendar', label: 'スタンプ帳', icon: CalendarIcon },
          { id: 'stats', label: 'データ分析', icon: TrendingUp },
          { id: 'gear', label: 'ギア/JSON', icon: Wrench }
        ].map((item) => {
          const IconComponent = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`flex flex-col items-center justify-center py-1.5 rounded-xl transition ${
                active
                  ? 'bg-rose-600/20 text-rose-400 font-black'
                  : 'text-zinc-500 hover:text-zinc-300 font-semibold'
              }`}
            >
              <IconComponent className="w-5 h-5 mb-0.5" />
              <span className="text-[10px] truncate max-w-full">{item.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
