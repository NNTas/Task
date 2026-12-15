"use client";

import { useState, useEffect, useRef } from "react";
import { Layers, LayoutDashboard, CalendarDays, KeyRound, Clock3, Plus, ListTodo, Repeat2, Timer, ExternalLink, Shield, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

import DayScheduleWorkspace from "@/components/day-schedule-workspace";
import { useDaySchedules } from "@/hooks/use-day-schedules";
import { useWindowsAccess } from "@/hooks/use-windows-access";
import { useScheduleAutomation } from "@/hooks/use-schedule-automation";
import { useStartup } from "@/hooks/use-startup";
import { useCheatDay } from "@/hooks/use-cheat-day";
import { useDeveloperMode } from "@/hooks/use-developer-mode";
import DeveloperPanel from "@/components/developer-panel";
import { useIdleGuard } from "@/hooks/use-idle-guard";
import TaskCard from "@/components/task-card";
import FreeTimerPanel from "@/components/free-timer-panel";
import { useTimerWindow } from "@/hooks/use-timer-window";
import type { TimerAction, TimerSnapshot } from "@/lib/timer-window";
import { getDesktopWindow } from "@/lib/desktop-window";
import {
  formatTime, getDaysInMonth, getFirstDayOfMonth, formatJapaneseDate, sortTodos,
  type Todo, type SortType,
} from "@/lib/todo-utils";

export default function Home() {
  const [todos, setTodos] = useState<Todo[]>([]);
  const [input, setInput] = useState("");
  const [isDaily, setIsDaily] = useState(false);
  const [dueDate, setDueDate] = useState("");
  const [timerPreset, setTimerPreset] = useState("none");
  const [customMinutes, setCustomMinutes] = useState("25");
  const [customSeconds, setCustomSeconds] = useState("00");
  const [taskColor, setTaskColor] = useState<"red" | "orange" | "yellow" | "green" | "blue" | "indigo" | "purple">("blue");

  // フリータイマー
  const [freeMinutesInput, setFreeMinutesInput] = useState("25");
  const [freeSecondsInput, setFreeSecondsInput] = useState("00");
  const [freeRemaining, setFreeRemaining] = useState(25 * 60);
  const [freeIsRunning, setFreeIsRunning] = useState(false);
  const [freeIsPomodoro, setFreeIsPomodoro] = useState(true);

  // タスクタイマー
  const [activeTodoId, setActiveTodoId] = useState<string | null>(null);
  const [taskRemaining, setTaskRemaining] = useState(0);
  const [taskIsRunning, setTaskIsRunning] = useState(false);

  // UI状態
  const [clockSize, setClockSize] = useState<"small" | "medium" | "large" | "none">("medium");
  const [clockOpacity, setClockOpacity] = useState(100);
  const [showClockMenu, setShowClockMenu] = useState(false);
  const [activeTab, setActiveTab] = useState<"tasks" | "calendar" | "schedule-display" | "schedule-settings">("tasks");
  const [showTaskInputPanel, setShowTaskInputPanel] = useState(false);
  const [selectedCalendarDate, setSelectedCalendarDate] = useState<string>("");

  // 警告・削除
  const [deleteConfirmTodo, setDeleteConfirmTodo] = useState<Todo | null>(null);
  const [overdueAlert, setOverdueAlert] = useState<Todo[]>([]);
  const [urgentTodoIds, setUrgentTodoIds] = useState<string[]>([]);

  // ソート
  const [normalSort, setNormalSort] = useState<SortType>("due");

  // カレンダー用
  const [currentMonth, setCurrentMonth] = useState(new Date());

  // サボり監視モード関連
  const [isSabotageMode, setIsSabotageMode] = useState(false);
  const [storageReady, setStorageReady] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [fullscreenError, setFullscreenError] = useState("");
  const wasMonitoring = useRef(false);
  const [sabotagePassword, setSabotagePassword] = useState<string>("");
  const [showPasswordPrompt, setShowPasswordPrompt] = useState(false); // 設定ダイアログ
  const [showStopPrompt, setShowStopPrompt] = useState(false); // 解除ダイアログ
  const [showChangePasswordPrompt, setShowChangePasswordPrompt] = useState(false); // パスワード変更ダイアログ
  const [oldPasswordInput, setOldPasswordInput] = useState("");
  const [newPasswordInput, setNewPasswordInput] = useState("");
  const [passwordInput, setPasswordInput] = useState("");
  const [passwordError, setPasswordError] = useState("");

  // デイリータスク調整関連
  const [showDailyAdjustPanel, setShowDailyAdjustPanel] = useState(false);
  const [adjustDailyTodos, setAdjustDailyTodos] = useState<Todo[]>([]);
  const [adjustPasswordInput, setAdjustPasswordInput] = useState("");

  // 削除パスワード関連
  const [showDeletePasswordPrompt, setShowDeletePasswordPrompt] = useState(false);
  const [deletePasswordInput, setDeletePasswordInput] = useState("");
  const [pendingDeleteTodo, setPendingDeleteTodo] = useState<Todo | null>(null);

  // デイリータスク完了チェック
  const isAllDailyCompleted = () => {
    const daily = todos.filter(t => t.isDaily);
    return daily.length > 0 && daily.every(t => t.completed);
  };

  const dev = useDeveloperMode();
  const realCheat = useCheatDay();
  const cheat = {...realCheat,active:dev.enabled&&dev.cheatOverride!==null?dev.cheatOverride:realCheat.active};
  const hasPendingDaily = todos.some(t => t.isDaily && !t.completed);
  const monitoringRequired = storageReady && cheat.ready && !dev.enabled && !cheat.active && isSabotageMode && hasPendingDaily;
  const allDailyCompleted = isAllDailyCompleted();

  // TauriではOSのウィンドウAPI、ブラウザではFullscreen APIを使用。
  const enterFullscreen = () => {
    const desktop = getDesktopWindow();
    if (desktop) {
      setFullscreenError("");
      void desktop.setFullscreen(true)
        .then(() => desktop.isFullscreen())
        .then(setIsFullscreen)
        .catch(() => setFullscreenError("全画面表示に失敗しました。再試行してください。"));
      return;
    }
    if (document.fullscreenElement) {
      setIsFullscreen(true);
      setFullscreenError("");
      return;
    }
    if (!document.fullscreenEnabled || !document.documentElement.requestFullscreen) {
      setFullscreenError("この環境では全画面表示が利用できません。監視モードは継続しています。");
      return;
    }
    setFullscreenError("");
    void document.documentElement.requestFullscreen().catch(() => {
      setFullscreenError("全画面化できませんでした。下のボタンから再試行してください。");
    });
  };

  const leaveFullscreen = () => {
    const desktop = getDesktopWindow();
    if (desktop) {
      void desktop.setFullscreen(false)
        .then(() => desktop.isFullscreen())
        .then(setIsFullscreen)
        .catch(() => setFullscreenError("全画面解除に失敗しました。再試行してください。"));
    } else if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => setFullscreenError("全画面解除に失敗しました。"));
    }
  };

  const enableSabotageMode = () => {
    // 明示操作時だけ保存する。初回読み込み時の false で上書きしない。
    localStorage.setItem("sabotageMode", "true");
    setIsSabotageMode(true);
    if (hasPendingDaily && !getDesktopWindow()) enterFullscreen();
  };

  // localStorageからモード状態とパスワードを読み込み
  useEffect(() => {
    const savedMode = localStorage.getItem("sabotageMode");
    const savedPass = localStorage.getItem("sabotagePassword");

    if (savedMode === "true") {
      setIsSabotageMode(true);
    }
    if (savedPass) {
      setSabotagePassword(savedPass);
    }
  }, []);

  // モード開始
  const startSabotageMode = () => {
    if (!storageReady) return;
    if (!sabotagePassword) {
      setShowPasswordPrompt(true);
      setPasswordError("");
      setPasswordInput("");
    } else {
      enableSabotageMode();
    }
  };

  // パスワード設定完了
  const confirmPassword = () => {
    if (passwordInput.length < 4) {
      setPasswordError("パスワードは4文字以上で設定してください");
      return;
    }
    setSabotagePassword(passwordInput);
    localStorage.setItem("sabotagePassword", passwordInput);
    enableSabotageMode();
    setShowPasswordPrompt(false);
    setPasswordInput("");
    setPasswordError("");
  };

  // モード解除リクエスト
  const requestStopSabotageMode = () => {
    setShowStopPrompt(true);
    setPasswordInput("");
    setPasswordError("");
  };

  const stopSabotageMode = () => {
    if (passwordInput === sabotagePassword) {
      localStorage.setItem("sabotageMode", "false");
      setIsSabotageMode(false);
      setShowStopPrompt(false);
      setPasswordInput("");
      setPasswordError("");
      if (!monitoringRequired) leaveFullscreen();
    } else {
      setPasswordError("パスワードが違います");
    }
  };

  // パスワード変更
  const requestChangePassword = () => {
    setShowChangePasswordPrompt(true);
    setOldPasswordInput("");
    setNewPasswordInput("");
    setPasswordError("");
  };

  const changePassword = () => {
    if (oldPasswordInput !== sabotagePassword) {
      setPasswordError("元のパスワードが違います");
      return;
    }
    if (newPasswordInput.length < 4) {
      setPasswordError("新しいパスワードは4文字以上で設定してください");
      return;
    }
    setSabotagePassword(newPasswordInput);
    localStorage.setItem("sabotagePassword", newPasswordInput);
    setShowChangePasswordPrompt(false);
    setOldPasswordInput("");
    setNewPasswordInput("");
    setPasswordError("");
    alert("パスワードを変更しました");
  };

  // デイリータスク調整開始
  const startDailyAdjust = () => {
    setAdjustDailyTodos([...dailyTodos].sort((a, b) => (a.order || 0) - (b.order || 0)));
    setShowDailyAdjustPanel(true);
    setAdjustPasswordInput("");
    setPasswordError("");
  };

  // 調整完了
  const confirmDailyAdjust = () => {
    if (adjustPasswordInput !== sabotagePassword) {
      setPasswordError("パスワードが違います");
      return;
    }
    setTodos(prev => prev.filter(t => !t.isDaily).concat(adjustDailyTodos));
    setShowDailyAdjustPanel(false);
    setAdjustPasswordInput("");
    setPasswordError("");
    alert("デイリータスクを調整しました");
  };

  // 調整画面での編集
  const updateAdjustTodo = (id: string, updates: Partial<Todo>) => {
    setAdjustDailyTodos(prev => prev.map(t => t.id === id ? { ...t, ...updates } : t));
  };

  // 並び順変更
  const updateOrder = (id: string, newOrder: number) => {
    setAdjustDailyTodos(prev => {
      const newList = [...prev];
      const index = newList.findIndex(t => t.id === id);
      if (index > -1) {
        const [moved] = newList.splice(index, 1);
        newList.splice(newOrder - 1, 0, moved);
      }
      return newList.map((t, i) => ({ ...t, order: i + 1 }));
    });
  };

  // 削除パスワード確認
  const confirmDeleteWithPassword = () => {
    if (deletePasswordInput === sabotagePassword) {
      if (pendingDeleteTodo) {
        setTodos(todos.filter(t => t.id !== pendingDeleteTodo.id));
        if (activeTodoId === pendingDeleteTodo.id) resetTaskTimer();
      }
      setShowDeletePasswordPrompt(false);
      setDeletePasswordInput("");
      setPasswordError("");
      setPendingDeleteTodo(null);
      alert("タスクを削除しました");
    } else {
      setPasswordError("パスワードが違います");
    }
  };

  // 全画面の実際の状態を監視する。タスク更新では全画面を解除しない。
  useEffect(() => {
    const desktop = getDesktopWindow();
    if (desktop) {
      let disposed = false;
      let reading = false;
      const sync = async () => {
        if (reading) return;
        reading = true;
        try {
          const active = await desktop.isFullscreen();
          if (!disposed) setIsFullscreen(active);
        } catch {
          // 状態取得失敗でモードやタスクを変更しない。
        } finally {
          reading = false;
        }
      };
      void sync();
      const interval = window.setInterval(sync, 1000);
      return () => { disposed = true; window.clearInterval(interval); };
    }
    const syncFullscreen = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
      if (document.fullscreenElement) setFullscreenError("");
    };
    syncFullscreen();
    document.addEventListener("fullscreenchange", syncFullscreen);
    return () => document.removeEventListener("fullscreenchange", syncFullscreen);
  }, []);

  // 監視中の通常のページ離脱ではブラウザ標準の確認を表示する。
  // 強制終了・OS操作・確認画面からの離脱は妨げない。
  useEffect(() => {
    if (!monitoringRequired) return;
    const desktop = getDesktopWindow();
    if (desktop) {
      let disposed = false;
      let unlisten: (() => void) | undefined;
      void desktop.onCloseRequested(event => {
        if (!disposed && !window.confirm("未完了のデイリータスクがあります。監視設定を保持したまま終了しますか？")) {
          event.preventDefault();
        }
      }).then(cleanup => {
        if (disposed) cleanup();
        else unlisten = cleanup;
      }).catch(() => {
        if (!disposed) console.warn("終了確認を登録できませんでした");
      });
      return () => { disposed = true; unlisten?.(); };
    }
    const confirmLeave = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", confirmLeave);
    return () => window.removeEventListener("beforeunload", confirmLeave);
  }, [monitoringRequired]);

  // 全完了への遷移時だけ全画面を解除・通知する。監視設定は翌日も保持。
  useEffect(() => {
    if (!wasMonitoring.current && monitoringRequired && getDesktopWindow()) {
      enterFullscreen();
    }
    if (wasMonitoring.current && !monitoringRequired) {
      setFullscreenError("");
      leaveFullscreen();
      if (isSabotageMode && allDailyCompleted) {
        alert("デイリータスク全て完了！フルスクリーンを一時解除しました。明日また頑張れ！");
      }
    }
    wasMonitoring.current = monitoringRequired;
  }, [monitoringRequired, isSabotageMode, allDailyCompleted]);

  // タブタイトル
  useEffect(() => {
    if (taskIsRunning || freeIsRunning) {
      const totalSeconds = taskIsRunning ? taskRemaining : freeRemaining;
      const m = Math.floor(totalSeconds / 60).toString().padStart(2, "0");
      const s = (totalSeconds % 60).toString().padStart(2, "0");
      document.title = `${m}:${s} - DayStack`;
    } else {
      document.title = "DayStack";
    }
  }, [taskRemaining, freeRemaining, taskIsRunning, freeIsRunning]);

  // localStorage
  useEffect(() => {
    const saved = localStorage.getItem("todos");
    if (saved) {
      const loaded = JSON.parse(saved);
      setTodos(loaded);
      checkOverdue(loaded);
    }
    const savedClockSize = localStorage.getItem("clockSize");
    if (savedClockSize) setClockSize(savedClockSize as any);
    const savedClockOpacity = localStorage.getItem("clockOpacity");
    if (savedClockOpacity) setClockOpacity(Number(savedClockOpacity));
    const savedNormalSort = localStorage.getItem("normalSort");
    if (savedNormalSort) setNormalSort(savedNormalSort as SortType);
    setStorageReady(true);
  }, []);

  useEffect(() => {
    if (!storageReady) return;
    localStorage.setItem("todos", JSON.stringify(todos));
    localStorage.setItem("clockSize", clockSize);
    localStorage.setItem("clockOpacity", clockOpacity.toString());
    localStorage.setItem("normalSort", normalSort);
    checkOverdue(todos);
  }, [todos, clockSize, clockOpacity, normalSort, storageReady]);

  const checkOverdue = (todosList: Todo[]) => {
    const now = new Date();
    now.setHours(0, 0, 0, 0);
    const overdue = todosList.filter(t => !t.isDaily && !t.completed && t.dueDate && new Date(t.dueDate) < now);
    if (overdue.length > 0) {
      setOverdueAlert(overdue);
    }
  };

  useEffect(() => {
    if (activeTab === "tasks") {
      setShowTaskInputPanel(false);
    }
  }, [activeTab]);

  // デイリーリセット
  useEffect(() => {
    if (!storageReady) return;
    const checkAndResetDaily = () => {
      const now = new Date();
      const currentDateStr = now.toISOString().split('T')[0];
      const needsReset = todos.some(t => t.isDaily && t.lastResetDate !== currentDateStr);

      if (needsReset && (now.getHours() >= 5 || now.getHours() < 1)) {
        setTodos(prev =>
          prev.map(t =>
            t.isDaily && t.lastResetDate !== currentDateStr
              ? { ...t, completed: false, lastResetDate: currentDateStr }
              : t
          )
        );
      }
    };

    checkAndResetDaily();
    const interval = setInterval(checkAndResetDaily, 60 * 1000);
    return () => clearInterval(interval);
  }, [todos, storageReady]);

  const addTodo = () => {
    if (!input.trim()) return;

    let totalSeconds = 0;
    if (isDaily) {
      if (timerPreset === "10") totalSeconds = 10 * 60;
      else if (timerPreset === "25") totalSeconds = 25 * 60;
      else if (timerPreset === "30") totalSeconds = 30 * 60;
      else if (timerPreset === "custom") {
        totalSeconds = (parseInt(customMinutes) || 0) * 60 + (parseInt(customSeconds) || 0);
      }
    }

    const newTodo: Todo = {
      id: crypto.randomUUID(),
      text: input.trim(),
      completed: false,
      isDaily,
      dueDate: !isDaily && dueDate ? dueDate : undefined,
      lastResetDate: isDaily ? new Date().toISOString().split('T')[0] : undefined,
      timerMinutes: isDaily && timerPreset !== "none" ? Math.floor(totalSeconds / 60) : undefined,
      timerSeconds: isDaily && timerPreset !== "none" ? totalSeconds % 60 || 0 : undefined,
      color: taskColor,
      completedCount: 0,
      order: isDaily ? (dailyTodos.length + 1) : 0,
    };

    setTodos([...todos, newTodo]);
    setInput("");
    setDueDate("");
    setTimerPreset("none");
    setCustomMinutes("25");
    setCustomSeconds("00");
    setShowTaskInputPanel(false);
  };

  const requestDelete = (todo: Todo) => {
    if (todo.isDaily && (todo.completedCount || 0) > 0) {
      setPendingDeleteTodo(todo);
      setShowDeletePasswordPrompt(true);
      setDeletePasswordInput("");
      setPasswordError("");
    } else {
      setTodos(todos.filter(t => t.id !== todo.id));
      if (activeTodoId === todo.id) resetTaskTimer();
    }
  };

  const confirmDelete = (todo: Todo) => {
    setTodos(todos.filter(t => t.id !== todo.id));
    if (activeTodoId === todo.id) resetTaskTimer();
    setDeleteConfirmTodo(null);
  };

  const markOverdueAsDone = () => {
    overdueAlert.forEach(t => {
      setTodos(prev => prev.filter(p => p.id !== t.id));
    });
    setOverdueAlert([]);
  };

  const markAsUrgent = () => {
    setUrgentTodoIds(overdueAlert.map(t => t.id));
    setOverdueAlert([]);
  };

  const resetTaskTimer = () => {
    setTaskIsRunning(false);
    setActiveTodoId(null);
    setTaskRemaining(0);
  };

  const playBeep = () => {
    const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.connect(g);
    g.connect(ctx.destination);
    o.frequency.value = 900;
    o.type = "sine";
    g.gain.setValueAtTime(0.3, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.5);
    o.start();
    o.stop(ctx.currentTime + 0.5);
  };

  useEffect(() => {
    if (cheat.active || !taskIsRunning || taskRemaining <= 0) return;
    const interval = setInterval(() => {
      setTaskRemaining(prev => {
        if (prev <= 1) {
          setTaskIsRunning(false);
          playBeep();
          if (activeTodoId) {
            setTodos(prevTodos => prevTodos.map(t => t.id === activeTodoId ? { ...t, completed: true, completedCount: (t.completedCount || 0) + 1 } : t));
            setActiveTodoId(null);
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [taskIsRunning, taskRemaining, activeTodoId, cheat.active]);

  useEffect(() => {
    if (cheat.active || !freeIsRunning || freeRemaining <= 0) return;
    const interval = setInterval(() => {
      setFreeRemaining(prev => {
        if (prev <= 1) {
          setFreeIsRunning(false);
          playBeep();
          return freeIsPomodoro ? 5 * 60 : 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [freeIsRunning, freeRemaining, freeIsPomodoro, cheat.active]);

  const startFreeTimer = () => {
    if(cheat.active)return;
    const mins = freeIsPomodoro ? 25 : (parseInt(freeMinutesInput) || 0);
    const secs = freeIsPomodoro ? 0 : (parseInt(freeSecondsInput) || 0);
    const total = mins * 60 + secs;
    if (total > 0) {
      setFreeRemaining(total);
      setFreeIsRunning(true);
    }
  };

  const currentTime=dev.now?new Date(dev.now):null;


  const getDateColor = (dateStr: string) => {
    const dayTasks = todos.filter(t => !t.isDaily && t.dueDate === dateStr && t.color);
    return dayTasks.length > 0 ? dayTasks[0].color! : null;
  };

  const colorClasses = {
    red: "bg-red-500",
    orange: "bg-orange-500",
    yellow: "bg-yellow-500",
    green: "bg-green-500",
    blue: "bg-blue-500",
    indigo: "bg-indigo-500",
    purple: "bg-purple-500",
  };

  const handleDateClick = (dateStr: string) => {
    if (activeTab !== "calendar") return;
    setSelectedCalendarDate(dateStr);
    setDueDate(dateStr);
    setIsDaily(false);
    setInput("");
    setShowTaskInputPanel(true);
  };

  const closeAllPanels = () => {
    setShowClockMenu(false);
    setShowTaskInputPanel(false);
    setDeleteConfirmTodo(null);
  };

  const normalTodos = sortTodos(todos.filter(t => !t.isDaily), normalSort);
  const dailyTodos = todos.filter(t => t.isDaily).sort((a, b) => (a.order || 0) - (b.order || 0));

  const startTodoTimer = (todo: Todo) => {
    if(cheat.active)return;
    const total = (todo.timerMinutes || 0) * 60 + (todo.timerSeconds || 0);
    if (total === 0) return;
    setActiveTodoId(todo.id);
    setTaskRemaining(total);
    setTaskIsRunning(true);
  };

  const completeTodo = (todo: Todo) => {
    setTodos(prevTodos => prevTodos.map(t => t.id === todo.id ? { ...t, completed: true, completedCount: (t.completedCount || 0) + 1 } : t));
  };

  const windowsAccess=useWindowsAccess();
  const scheduleAccess=dev.enabled?{...windowsAccess.context,now:dev.now}:windowsAccess.context;
  const daySchedules=useDaySchedules(scheduleAccess,dev.enabled?dev.offset:undefined);
  const startup=useStartup();
  useEffect(()=>{if(!dev.enabled)realCheat.syncWake(daySchedules.store,windowsAccess.context);},[dev.enabled,realCheat.wakeArmed,realCheat.active,daySchedules.store,windowsAccess.context]);
  const automation=useScheduleAutomation({store:daySchedules.store,ready:daySchedules.ready,access:scheduleAccess,manualRunning:freeIsRunning,cheatActive:cheat.active,cheatReady:cheat.ready,beep:playBeep,developer:dev});
  const scheduled=automation.timer;
  const idle=useIdleGuard(taskIsRunning||freeIsRunning||Boolean(scheduled&&!scheduled.phase.startsWith("休憩")),cheat.active,playBeep);

  const timerSnapshot: TimerSnapshot = {
    minutes: freeMinutesInput,
    seconds: freeSecondsInput,
    remaining: scheduled?.remaining ?? freeRemaining,
    running: scheduled ? true : freeIsRunning,
    pomodoro: scheduled ? scheduled.occurrence.action.kind==="pomodoro" : freeIsPomodoro,
    scheduled: scheduled ? {label:scheduled.label,phase:scheduled.phase} : undefined,
    idleGuard: {enabled:idle.enabled,minutes:idle.minutes,warning:idle.warning},
  };

  const handleTimerAction = (action: TimerAction) => {
    if(action.kind==="idle-enabled"){idle.setEnabled(action.value);return;}
    if(action.kind==="idle-minutes"){idle.setMinutes(action.value);return;}
    if(cheat.active)return;
    if(scheduled){if(action.kind==="reset")automation.stopTimer();return;}
    switch (action.kind) {
      case "minutes":
        if (!freeIsRunning && !freeIsPomodoro) setFreeMinutesInput(action.value);
        break;
      case "seconds":
        if (!freeIsRunning && !freeIsPomodoro) setFreeSecondsInput(action.value);
        break;
      case "start":
        if (!freeIsRunning) startFreeTimer();
        break;
      case "toggle":
        setFreeIsRunning(prev => !prev);
        break;
      case "reset":
        setFreeIsRunning(false);
        setFreeRemaining(freeIsPomodoro ? 25 * 60 : 0);
        break;
      case "mode":
        if (!freeIsRunning) setFreeIsPomodoro(prev => !prev);
        break;
    }
  };
  const timerWindow = useTimerWindow(timerSnapshot, handleTimerAction);


  const dailyDone = dailyTodos.filter(todo => todo.completed).length;
  const dailyPercent = dailyTodos.length ? Math.round(dailyDone / dailyTodos.length * 100) : 0;

  return (
    <div className="ds-shell">
      {idle.warning&&!cheat.active&&!automation.warning&&<div className="ds-modal fixed inset-0 flex items-center justify-center z-[10500] p-4">
        <div className="ds-dialog p-6 max-w-md w-full text-center" role="alertdialog" aria-label="起きろゴラァ！">
          <h2 className="text-3xl font-bold text-red-600">起きろゴラァ！</h2>
          <p className="mt-3">タイマー作動中に {Math.floor(idle.idleSeconds/60)} 分以上PCの操作がありません。</p>
          <p className="mt-2 text-sm">マウスまたはキーボードを操作すると警告が解除されます。</p>
          <Button className="mt-5" onClick={idle.dismiss}>起きてる！</Button>
        </div>
      </div>}
      {automation.warning&&<div className="ds-modal fixed inset-0 flex items-center justify-center z-[11000] p-4">
        <div className="ds-dialog p-6 max-w-md w-full text-center" role="alertdialog" aria-label="睡眠時間の警告">
          <h2 className="text-2xl font-bold">睡眠時間になりました</h2>
          <p className="mt-2">{automation.warning.title} · 作業中のファイルを保存してください。</p>
          <p className="text-5xl font-mono my-5">{formatTime(automation.seconds)}</p>
          <p className="mb-4">{dev.enabled?"テスト：強制睡眠発動まで（PCはスリープしません）":"PCがスリープするまで"}</p>
          <Button variant="outline" onClick={automation.cancelSleep}>今回のみキャンセル</Button>
          {dev.enabled&&<div className="flex flex-wrap justify-center gap-2 mt-3"><Button onClick={()=>{dev.setSleepBypass(true);automation.cancelSleep();}}>俺は寝ない</Button><Button variant="outline" onClick={()=>dev.advance(1)}>+1分</Button><Button variant="outline" onClick={()=>dev.advance(3)}>+3分</Button></div>}
        </div>
      </div>}
      {/* パスワード設定ダイアログ（モード開始時） */}
      {showPasswordPrompt && (
        <div className="ds-modal fixed inset-0 flex items-center justify-center z-[10000] p-4">
          <div className="ds-dialog p-6 max-w-md w-full">
            <h3 className="text-2xl font-bold mb-6 text-center">サボり監視モード開始</h3>
            <p className="mb-4 text-center">解除用パスワードを設定してください（4文字以上）</p>
            <Input
              type="password"
              value={passwordInput}
              onChange={(e) => setPasswordInput(e.target.value)}
              placeholder="パスワード"
              className="mb-4"
            />
            {passwordError && <p className="text-red-600 text-center mb-4">{passwordError}</p>}
            <div className="flex gap-4 justify-center">
              <Button onClick={confirmPassword} className="flex-1">
                設定して開始
              </Button>
              <Button onClick={() => setShowPasswordPrompt(false)} variant="outline" className="flex-1">
                キャンセル
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* モード解除ダイアログ */}
      {showStopPrompt && (
        <div className="ds-modal fixed inset-0 flex items-center justify-center z-[10000] p-4">
          <div className="ds-dialog p-6 max-w-md w-full">
            <h3 className="text-2xl font-bold mb-6 text-center">モード解除</h3>
            <p className="mb-4 text-center">パスワードを入力してください</p>
            <Input
              type="password"
              value={passwordInput}
              onChange={(e) => setPasswordInput(e.target.value)}
              placeholder="パスワード"
              className="mb-4"
            />
            {passwordError && <p className="text-red-600 text-center mb-4">{passwordError}</p>}
            <div className="flex gap-4 justify-center">
              <Button onClick={stopSabotageMode} className="flex-1">
                解除する
              </Button>
              <Button onClick={() => setShowStopPrompt(false)} variant="outline" className="flex-1">
                キャンセル
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* パスワード変更ダイアログ */}
      {showChangePasswordPrompt && (
        <div className="ds-modal fixed inset-0 flex items-center justify-center z-[10000] p-4">
          <div className="ds-dialog p-6 max-w-md w-full">
            <h3 className="text-2xl font-bold mb-6 text-center">パスワード変更</h3>
            <p className="mb-4 text-center">元のパスワードと新しいパスワードを入力してください</p>
            <Input
              type="password"
              value={oldPasswordInput}
              onChange={(e) => setOldPasswordInput(e.target.value)}
              placeholder="元のパスワード"
              className="mb-4"
            />
            <Input
              type="password"
              value={newPasswordInput}
              onChange={(e) => setNewPasswordInput(e.target.value)}
              placeholder="新しいパスワード（4文字以上）"
              className="mb-4"
            />
            {passwordError && <p className="text-red-600 text-center mb-4">{passwordError}</p>}
            <div className="flex gap-4 justify-center">
              <Button onClick={changePassword} className="flex-1">
                変更する
              </Button>
              <Button onClick={() => setShowChangePasswordPrompt(false)} variant="outline" className="flex-1">
                キャンセル
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* デイリータスク調整ダイアログ */}
      {showDailyAdjustPanel && (
        <div className="ds-modal fixed inset-0 flex items-center justify-center z-[10000] p-4">
          <div className="ds-dialog p-6 max-w-lg w-full max-h-[80vh] overflow-y-auto">
            <h3 className="text-2xl font-bold mb-6 text-center">デイリータスク調整</h3>
            <div className="space-y-4 mb-6">
              {adjustDailyTodos.map((todo, index) => (
                <div key={todo.id} className="border p-4 rounded-xl">
                  <div className="flex items-center gap-2 mb-2">
                    <Input
                      type="number"
                      value={todo.order}
                      onChange={(e) => updateOrder(todo.id, parseInt(e.target.value) || index + 1)}
                      placeholder="順番"
                      className="w-16"
                    />
                    <Input
                      value={todo.text}
                      onChange={(e) => updateAdjustTodo(todo.id, { text: e.target.value })}
                      placeholder="名前"
                      className="flex-1"
                    />
                  </div>
                  <Select
                    value={todo.timerMinutes !== undefined ? "custom" : "none"}
                    onValueChange={(value) => {
                      if (value === "none") {
                        updateAdjustTodo(todo.id, { timerMinutes: undefined, timerSeconds: undefined });
                      } else {
                        let minutes = 0;
                        if (value === "10") minutes = 10;
                        if (value === "25") minutes = 25;
                        if (value === "30") minutes = 30;
                        updateAdjustTodo(todo.id, { timerMinutes: minutes, timerSeconds: 0 });
                      }
                    }}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="タイマー" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">なし</SelectItem>
                      <SelectItem value="10">10分</SelectItem>
                      <SelectItem value="25">25分</SelectItem>
                      <SelectItem value="30">30分</SelectItem>
                      <SelectItem value="custom">カスタム</SelectItem>
                    </SelectContent>
                  </Select>
                  {todo.timerMinutes !== undefined && (
                    <div className="flex items-center gap-2 mt-2">
                      <Input
                        type="number"
                        value={todo.timerMinutes}
                        onChange={(e) => updateAdjustTodo(todo.id, { timerMinutes: parseInt(e.target.value) || 0 })}
                        placeholder="分"
                        className="w-20 text-center"
                      />
                      <span className="text-xl">:</span>
                      <Input
                        type="number"
                        value={todo.timerSeconds}
                        onChange={(e) => updateAdjustTodo(todo.id, { timerSeconds: parseInt(e.target.value) || 0 })}
                        placeholder="秒"
                        className="w-20 text-center" min="0" max="59"
                      />
                    </div>
                  )}
                </div>
              ))}
            </div>
            <p className="mb-4 text-center">調整を完了するにはパスワードを入力してください</p>
            <Input
              type="password"
              value={adjustPasswordInput}
              onChange={(e) => setAdjustPasswordInput(e.target.value)}
              placeholder="パスワード"
              className="mb-4"
            />
            {passwordError && <p className="text-red-600 text-center mb-4">{passwordError}</p>}
            <div className="flex gap-4 justify-center">
              <Button onClick={confirmDailyAdjust} className="flex-1">
                調整完了
              </Button>
              <Button onClick={() => setShowDailyAdjustPanel(false)} variant="outline" className="flex-1">
                キャンセル
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* 削除パスワードダイアログ */}
      {showDeletePasswordPrompt && (
        <div className="ds-modal fixed inset-0 flex items-center justify-center z-[10000] p-4">
          <div className="ds-dialog p-6 max-w-md w-full">
            <h3 className="text-2xl font-bold mb-6 text-center">タスク削除</h3>
            <p className="mb-4 text-center">パスワードを入力してください</p>
            <Input
              type="password"
              value={deletePasswordInput}
              onChange={(e) => setDeletePasswordInput(e.target.value)}
              placeholder="パスワード"
              className="mb-4"
            />
            {passwordError && <p className="text-red-600 text-center mb-4">{passwordError}</p>}
            <div className="flex gap-4 justify-center">
              <Button onClick={confirmDeleteWithPassword} className="flex-1">
                削除する
              </Button>
              <Button onClick={() => setShowDeletePasswordPrompt(false)} variant="outline" className="flex-1">
                キャンセル
              </Button>
            </div>
          </div>
        </div>
      )}

      {(showClockMenu || showTaskInputPanel || deleteConfirmTodo || overdueAlert.length > 0) && (
        <div className="fixed inset-0 bg-black/50 z-20" onClick={closeAllPanels} />
      )}

      <div className="ds-toolbar-frame">
        <header className="ds-header" style={{ opacity: clockOpacity / 100 }}>
          <div className="ds-header-inner">
            <div className="ds-brand"><span className="ds-logo"><Layers size={23} strokeWidth={2.4} /></span><span>DayStack<small>DAILY WORKSPACE</small></span></div>
            <nav className="ds-nav ds-toolbar-nav" aria-label="メインメニュー">
              <button type="button" aria-current={activeTab === "tasks" ? "page" : undefined} onClick={() => { setActiveTab("tasks"); closeAllPanels(); }}><LayoutDashboard size={17} /> <span>タスク</span></button>
              <button type="button" aria-current={activeTab === "calendar" ? "page" : undefined} onClick={() => { setActiveTab("calendar"); closeAllPanels(); }}><CalendarDays size={17} /> <span>カレンダー</span></button>
              <button type="button" aria-current={activeTab === "schedule-display" ? "page" : undefined} onClick={() => { setActiveTab("schedule-display"); closeAllPanels(); }}><Clock3 size={17} /> <span>スケジュール表示</span></button>
              <button type="button" aria-current={activeTab === "schedule-settings" ? "page" : undefined} onClick={() => { setActiveTab("schedule-settings"); closeAllPanels(); }}><CalendarDays size={17} /> <span>スケジュール設定</span></button>
              <button type="button" onClick={() => { closeAllPanels(); void timerWindow.open(); }} disabled={timerWindow.busy} title="タイマーを別ウィンドウで開く"><Timer size={17} /> <span>タイマー</span></button>
              <button type="button" className={isSabotageMode ? "ds-nav-monitor-active" : ""} aria-pressed={isSabotageMode} onClick={isSabotageMode ? requestStopSabotageMode : startSabotageMode}><Shield size={17} /> <span>{isSabotageMode ? "監視解除" : "監視開始"}</span></button>
              <button type="button" aria-pressed={startup.enabled===true} disabled={startup.busy||startup.enabled===null} onClick={()=>void startup.toggle()} title="Windowsログイン時にDayStackを起動"><span>自動起動 {startup.enabled===null?"—":startup.enabled?"ON":"OFF"}</span></button>
              <button type="button" className={cheat.active?"ds-cheat-active":""} disabled={dev.enabled||!cheat.ready||cheat.busy||!daySchedules.ready||Boolean(automation.warning)||(!cheat.active&&cheat.remaining===0)} onClick={()=>void cheat.hide(daySchedules.store,windowsAccess.context,()=>{resetTaskTimer();setFreeIsRunning(false);automation.stopTimer();leaveFullscreen();closeAllPanels();})} title="月2回まで、今日の予定を休止"><span>{cheat.active?"チートデイ · 最小化":"チートデイ "+cheat.remaining+"/2"}</span></button>
              {dev.available&&<button type="button" className={dev.enabled?"ds-cheat-active":""} aria-pressed={dev.enabled} disabled={dev.busy} onClick={()=>{closeAllPanels();void dev.toggle();}}><span>開発者モード {dev.enabled?"ON":"OFF"}</span></button>}
              <button type="button" onClick={requestChangePassword}><KeyRound size={17} /> <span>パスワード</span></button>
            </nav>
            <div className="ds-header-actions">
              {currentTime && clockSize !== "none" && <span className={`ds-clock ds-clock-${clockSize}`}>{currentTime.toLocaleTimeString("ja-JP", { hour: "2-digit", minute: "2-digit", second: "2-digit" })}</span>}
              <button type="button" className="ds-icon-button" aria-label="時計・タスクバーの設定" title="時計・タスクバーの設定" aria-expanded={showClockMenu} onClick={() => setShowClockMenu(!showClockMenu)}><Clock3 size={19} /></button>
            </div>
          </div>
          {monitoringRequired && (
            <div className="ds-toolbar-monitor" role="status">
              <span><Shield size={15} /> サボり監視中 · 残り {dailyTodos.length - dailyDone} 件</span>
              <span>{isFullscreen ? "全画面表示中" : fullscreenError || "全画面解除中（監視は継続）"}</span>
              <button type="button" onClick={isFullscreen ? leaveFullscreen : enterFullscreen}>{isFullscreen ? "全画面解除" : "全画面に戻る"}</button>
            </div>
          )}
        </header>
        {showClockMenu && (
          <div className="ds-popover ds-toolbar-popover w-64">
            <div className="mb-6">
              <p className="text-lg font-medium mb-3">時計のサイズ</p>
              {["なし", "小", "中", "大"].map(size => (
                <button key={size} className="block w-full text-left px-4 py-2 hover:bg-gray-100 dark:hover:bg-gray-700 rounded-lg" onClick={() => setClockSize(size === "なし" ? "none" : size === "小" ? "small" : size === "中" ? "medium" : "large")}>
                  {size} {clockSize === (size === "なし" ? "none" : size === "小" ? "small" : size === "中" ? "medium" : "large") && "✓"}
                </button>
              ))}
            </div>
            <div>
              <label htmlFor="toolbar-opacity" className="block text-sm font-medium mb-3">タスクバー全体の透明度: {clockOpacity}%</label>
              <input id="toolbar-opacity" type="range" min="20" max="100" value={clockOpacity} onChange={(e) => setClockOpacity(Number(e.target.value))} className="w-full h-3 bg-gray-300 rounded-lg appearance-none cursor-pointer" />
            </div>
            <Button onClick={() => setShowClockMenu(false)} className="mt-5 w-full">閉じる</Button>
          </div>
        )}
      </div>
      <DeveloperPanel dev={dev} cheatActive={cheat.active}/>
      {dev.error&&<div role="alert" className="ds-timer-error">{dev.error}</div>}
      {cheat.active&&<div className="ds-automation-status ds-cheat-banner" role="status">チートデイ中 · 本日の予定・監視は休止中（睡眠を除く） · 今月残り {cheat.remaining} 回</div>}
      {cheat.error&&<div className="ds-timer-error" role="alert">{cheat.error}</div>}
      {idle.error&&<div className="ds-timer-error" role="alert">{idle.error}</div>}
      {startup.error&&<div className="ds-timer-error" role="alert">{startup.error}</div>}
      {scheduled&&<div className="ds-automation-status ds-scheduled-banner" role="status">
        <span>自動タイマー · {scheduled.label} · {scheduled.phase} · {formatTime(scheduled.remaining)}</span>
        <Button size="sm" variant="outline" onClick={()=>void timerWindow.open()}>別窓で表示</Button>
        <Button size="sm" variant="outline" onClick={automation.stopTimer}>停止</Button>
      </div>}
      {automation.status&&<div className="ds-automation-status" role="status">{automation.status}</div>}
      {timerWindow.error && <div className="ds-timer-error" role="alert">{timerWindow.error}</div>}

      <div>
        <div hidden={activeTab !== "schedule-display" && activeTab !== "schedule-settings"}>
          <DayScheduleWorkspace mode={activeTab === "schedule-settings" ? "settings" : "display"} store={daySchedules.store} ready={daySchedules.ready} error={daySchedules.error} save={daySchedules.save} open={() => void daySchedules.open()} opening={daySchedules.opening} access={scheduleAccess} accessStatus={windowsAccess.status} virtualNow={dev.enabled?dev.now:undefined} />
        </div>
        {activeTab === "calendar" && (
          <div className="ds-content">
            <div className="max-w-5xl mx-auto">
              <div className="ds-page-intro"><p className="ds-eyebrow">PLAN YOUR DAYS</p><h1>カレンダー</h1><p>期限を一覧で確認して、予定を組み立てる。</p></div>
              <Card className="ds-panel ds-calendar p-5 sm:p-7">
                <div className="flex justify-between items-center mb-8">
                  <button onClick={() => setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() - 1))} className="text-3xl p-3 rounded-full hover:bg-gray-100 dark:hover:bg-gray-700">‹</button>
                  <h2 className="text-3xl font-bold text-gray-800 dark:text-white">
                    {currentMonth.getFullYear()}年 {currentMonth.getMonth() + 1}月
                  </h2>
                  <button onClick={() => setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() + 1))} className="text-3xl p-3 rounded-full hover:bg-gray-100 dark:hover:bg-gray-700">›</button>
                </div>
                <div className="grid grid-cols-7 gap-2 text-center text-lg font-medium text-gray-600 dark:text-gray-400 mb-4">
                  {["日", "月", "火", "水", "木", "金", "土"].map(d => <div key={d}>{d}</div>)}
                </div>
                <div className="grid grid-cols-7 gap-2">
                  {Array.from({ length: getFirstDayOfMonth(currentMonth) }, (_, i) => <div key={`empty-${i}`} />)}
                  {Array.from({ length: getDaysInMonth(currentMonth) }, (_, i) => {
                    const day = i + 1;
                    const dateStr = `${currentMonth.getFullYear()}-${String(currentMonth.getMonth() + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
                    const cellColor = getDateColor(dateStr);
                    const isToday = dateStr === new Date().toISOString().split('T')[0];
                    return (
                      <button
                        key={day}
                        onClick={() => handleDateClick(dateStr)}
                        className={`min-h-[76px] sm:min-h-[90px] rounded-xl text-lg font-semibold transition-all flex items-center justify-center relative ${
                          cellColor ? colorClasses[cellColor] : isToday ? "bg-blue-200 dark:bg-blue-900" : "bg-gray-100 dark:bg-gray-700 hover:bg-gray-200 dark:hover:bg-gray-600"
                        } ${cellColor ? "text-white hover:opacity-80" : "text-gray-800 dark:text-white"}`}
                        style={cellColor && showTaskInputPanel && selectedCalendarDate === dateStr ? { backgroundColor: "#000" } : {}}
                      >
                        {day}
                      </button>
                    );
                  })}
                </div>
              </Card>
            </div>
          </div>
        )}

        {activeTab === "tasks" && (
          <main className="ds-content">
            <div className="ds-page-intro ds-dashboard-intro">
              <div><p className="ds-eyebrow">YOUR DAILY OVERVIEW</p><h1>今日のタスク</h1><p>{currentTime ? currentTime.toLocaleDateString("ja-JP", { year: "numeric", month: "long", day: "numeric", weekday: "long" }) : "今日も一つずつ、積み重ねよう。"}</p></div>
              <span className={`ds-status ${isSabotageMode ? "ds-status-active" : ""}`}><Shield size={15} /> {isSabotageMode ? "サボり監視中" : "監視モード OFF"}</span>
            </div>
            <div className="ds-stats">
              <div className="ds-stat"><span className="ds-stat-icon"><ListTodo size={19} /></span><div><span>通常タスク</span><strong>{normalTodos.length}<small> 件</small></strong></div></div>
              <div className="ds-stat"><span className="ds-stat-icon ds-stat-green"><Repeat2 size={19} /></span><div><span>デイリー残り</span><strong>{dailyTodos.length - dailyDone}<small> / {dailyTodos.length} 件</small></strong></div></div>
              <div className="ds-stat ds-stat-progress"><span className="ds-stat-icon ds-stat-green"><CheckCircle2 size={19} /></span><div><span>今日の達成率</span><strong>{dailyPercent}<small>%</small></strong><div className="ds-progress" role="progressbar" aria-label="デイリータスク達成率" aria-valuenow={dailyPercent} aria-valuemin={0} aria-valuemax={100}><i style={{width: dailyPercent + "%"}} /></div></div></div>
            </div>

            <Card className="ds-panel ds-composer"><div className="ds-section-heading"><Plus size={19} /><h2>タスクを追加</h2></div>
              <div className="flex flex-col gap-6">
                <Input value={input} onChange={e => setInput(e.target.value)} placeholder="新しいタスクを入力..." onKeyDown={e => e.key === "Enter" && addTodo()} className="text-base h-11" />

                <div className="ds-fields">
                  <div className="flex items-center gap-4">
                    <label className="text-lg font-medium">種類：</label>
                    <select value={isDaily ? "daily" : "normal"} onChange={e => setIsDaily(e.target.value === "daily")} className="px-5 py-3 border rounded-xl text-lg bg-gray-50 dark:bg-gray-700">
                      <option value="normal">通常タスク</option>
                      <option value="daily">デイリータスク</option>
                    </select>
                  </div>

                  {!isDaily && (
                    <div className="flex items-center gap-4">
                      <label className="text-lg font-medium">期限：</label>
                      <Input type="date" value={dueDate} onChange={e => setDueDate(e.target.value)} className="text-lg" />
                    </div>
                  )}

                  <div className="flex items-center gap-4">
                    <label className="text-lg font-medium">色：</label>
                    <select value={taskColor} onChange={e => setTaskColor(e.target.value as any)} className="px-5 py-3 border rounded-xl text-lg bg-gray-50 dark:bg-gray-700">
                      <option value="red">赤</option>
                      <option value="orange">橙</option>
                      <option value="yellow">黄</option>
                      <option value="green">緑</option>
                      <option value="blue">青</option>
                      <option value="indigo">藍</option>
                      <option value="purple">紫</option>
                    </select>
                  </div>

                  {isDaily && (
                    <div className="flex items-center gap-4">
                      <label className="text-lg font-medium">タイマー：</label>
                      <select value={timerPreset} onChange={e => setTimerPreset(e.target.value)} className="px-5 py-3 border rounded-xl text-lg bg-gray-50 dark:bg-gray-700">
                        <option value="none">なし</option>
                        <option value="10">10分</option>
                        <option value="25">25分</option>
                        <option value="30">30分</option>
                        <option value="custom">カスタム</option>
                      </select>
                      {timerPreset === "custom" && (
                        <div className="flex items-center gap-2">
                          <Input type="number" value={customMinutes} onChange={e => setCustomMinutes(e.target.value)} placeholder="分" className="w-20 text-center" />
                          <span className="text-xl">:</span>
                          <Input type="number" value={customSeconds} onChange={e => setCustomSeconds(e.target.value)} placeholder="秒" className="w-20 text-center" min="0" max="59" />
                        </div>
                      )}
                    </div>
                  )}

                  <Button onClick={addTodo} size="lg" className="ds-primary h-11 text-sm">
                    タスク追加
                  </Button>
                </div>
              </div>
            </Card>

            {taskIsRunning && activeTodoId && (
              <Card className="ds-active-timer">
                <div className="text-center">
                  <p className="text-2xl font-medium mb-6">
                    タスク「{todos.find(t => t.id === activeTodoId)?.text}」作業中
                  </p>
                  <p className="text-8xl font-bold font-mono mb-8">{formatTime(taskRemaining)}</p>
                  <Button onClick={resetTaskTimer} variant="destructive" size="lg" className="text-xl">
                    中止する
                  </Button>
                </div>
              </Card>
            )}

            <div className="ds-task-grid">
              <div>
                <div className="flex items-center justify-between gap-2 mb-4 flex-wrap">
                  <h2 className="ds-list-title"><ListTodo size={20} />通常タスク <small>{normalTodos.length}</small></h2>
                  <select value={normalSort} onChange={e => setNormalSort(e.target.value as SortType)} className="px-4 py-2 border rounded-lg bg-gray-50 dark:bg-gray-700">
                    <option value="added">追加順</option>
                    <option value="color">色順</option>
                    <option value="due">期限順</option>
                    <option value="custom">カスタム（現在無効）</option>
                  </select>
                </div>
                <div className="space-y-3">
                  {normalTodos.map(todo => (
                    <TaskCard
                      key={todo.id}
                      todo={todo}
                      isActive={activeTodoId === todo.id}
                      onStart={startTodoTimer}
                      onToggle={() => {}}
                      onDelete={requestDelete}
                      urgentTodoIds={urgentTodoIds}
                      isSabotageMode={isSabotageMode}
                      completeTodo={completeTodo}
                    />
                  ))}
                  {normalTodos.length === 0 && <Card className="ds-empty">通常タスクはありません</Card>}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between gap-2 mb-4 flex-wrap">
                  <h2 className="ds-list-title"><Repeat2 size={20} />デイリータスク <small>{dailyDone}/{dailyTodos.length}</small></h2>
                  <Button onClick={startDailyAdjust} variant="outline" className="text-xl">
                    調整
                  </Button>
                </div>
                <div className="space-y-3">
                  {dailyTodos.map(todo => (
                    <TaskCard
                      key={todo.id}
                      todo={todo}
                      isActive={activeTodoId === todo.id}
                      onStart={startTodoTimer}
                      onToggle={(checked) => {
                        // 監視中はタイマー未完了のタスクを手動で完了できない。
                        if (monitoringRequired && checked && !todo.completed && todo.timerMinutes !== undefined) return;
                        setTodos(prev => prev.map(t => t.id === todo.id ? {
                          ...t,
                          completed: checked,
                          completedCount: checked && !t.completed ? (t.completedCount || 0) + 1 : t.completedCount,
                        } : t));
                        if (activeTodoId === todo.id) resetTaskTimer();
                      }}
                      onDelete={requestDelete}
                      urgentTodoIds={urgentTodoIds}
                      isSabotageMode={isSabotageMode}
                      completeTodo={completeTodo}
                    />
                  ))}
                  {dailyTodos.length === 0 && <Card className="ds-empty">デイリータスクはありません</Card>}
                </div>
              </div>
            </div>

            {timerWindow.detached ? (
              <Card className="ds-panel ds-timer-docked">
                <div><h2 className="ds-section-heading"><Timer size={19} /> フリータイマー</h2><p className="text-sm text-gray-500 mt-1">別ウィンドウで表示中 · {formatTime(timerSnapshot.remaining)}</p></div>
                <div className="flex flex-wrap gap-2">
                  <Button variant="outline" onClick={() => void timerWindow.open()} disabled={timerWindow.busy}>別窓を表示</Button>
                  <Button onClick={() => void timerWindow.close()} disabled={timerWindow.busy}>元の画面に戻す</Button>
                </div>
              </Card>
            ) : (
              <FreeTimerPanel state={timerSnapshot} onAction={handleTimerAction} onMove={() => void timerWindow.open()} busy={timerWindow.busy} disabled={cheat.active} />
            )}
          </main>
        )}
      </div>

  <div className={`ds-settings fixed right-0 top-0 h-full w-96 max-w-full z-[65] transition-transform duration-300 ${showTaskInputPanel ? "translate-x-0" : "translate-x-full"}`}>
        <div className="p-10 flex flex-col h-full">
          <h2 className="text-3xl font-bold mb-8">タスク追加 ({selectedCalendarDate})</h2>

          <div className="mb-8 flex-1 overflow-y-auto">
            <p className="text-lg font-medium mb-4">この日のタスク</p>
            {todos.filter(t => !t.isDaily && t.dueDate === selectedCalendarDate).length === 0 ? (
              <p className="text-gray-500">まだタスクはありません</p>
            ) : (
              <div className="space-y-4">
                {todos.filter(t => !t.isDaily && t.dueDate === selectedCalendarDate).map(todo => (
                  <TaskCard
                    key={todo.id}
                    todo={todo}
                    isActive={false}
                    onStart={() => {}}
                    onToggle={() => {}}
                    onDelete={requestDelete}
                    urgentTodoIds={urgentTodoIds}
                    isSabotageMode={isSabotageMode}
                    completeTodo={completeTodo}
                  />
                ))}
              </div>
            )}
          </div>

          <div className="border-t pt-8">
            <Input value={input} onChange={e => setInput(e.target.value)} placeholder="新しいタスクを入力" className="text-xl h-14 mb-6" autoFocus />

            <div className="mb-6">
              <label className="text-lg font-medium block mb-3">色を選択：</label>
              <select value={taskColor} onChange={e => setTaskColor(e.target.value as any)} className="w-full px-5 py-3 border rounded-xl text-lg bg-gray-50 dark:bg-gray-700">
                <option value="red">赤</option>
                <option value="orange">橙</option>
                <option value="yellow">黄</option>
                <option value="green">緑</option>
                <option value="blue">青</option>
                <option value="indigo">藍</option>
                <option value="purple">紫</option>
              </select>
            </div>

            <Button onClick={addTodo} size="lg" className="w-full text-xl py-8 mb-4">
              この日に追加
            </Button>

            <Button onClick={() => setShowTaskInputPanel(false)} variant="outline" size="lg" className="w-full text-xl py-6">
              閉じる
            </Button>
          </div>
        </div>
      </div>

      {deleteConfirmTodo && (
        <div className="ds-modal fixed inset-0 flex items-center justify-center z-[90] p-4">
          <div className="ds-dialog p-6 max-w-md mx-4">
            <h3 className="text-2xl font-bold mb-6 text-center">
              {deleteConfirmTodo.isDaily
                ? `デイリータスク「${deleteConfirmTodo.text}」を消去します。本当にいいのかな？かな？？`
                : `通常タスク「${deleteConfirmTodo.text}」を消去します。本当に終わったかな？かな？？`}
            </h3>
            <div className="flex gap-4 justify-center">
              <Button onClick={() => confirmDelete(deleteConfirmTodo)} variant="destructive" size="lg">
                はい、削除する
              </Button>
              <Button onClick={() => setDeleteConfirmTodo(null)} variant="outline" size="lg">
                キャンセル
              </Button>
            </div>
          </div>
        </div>
      )}

      {overdueAlert.length > 0 && (
        <div className="ds-modal fixed inset-0 flex items-center justify-center z-[90] p-4">
          <div className="ds-dialog p-6 max-w-lg mx-4 max-h-screen overflow-y-auto">
            <h3 className="text-3xl font-bold mb-8 text-center text-red-600">期限超過警告</h3>
            <div className="space-y-6 mb-8">
              {overdueAlert.map(todo => (
                <div key={todo.id} className="p-6 bg-red-100 dark:bg-red-900 rounded-xl">
                  <p className="text-2xl font-medium text-center">
                    タスク「{todo.text}」が期限を超過しています
                  </p>
                  <p className="text-xl text-center mt-3">
                    (期限 {formatJapaneseDate(todo.dueDate!)})
                  </p>
                  <p className="text-xl text-center mt-4 font-bold">
                    ちゃんと終わってるかな？かな？？
                  </p>
                </div>
              ))}
            </div>
            <div className="flex gap-6 justify-center">
              <Button onClick={markAsUrgent} variant="destructive" size="lg" className="text-2xl px-10 py-6">
                ヤバい！！
              </Button>
              <Button onClick={markOverdueAsDone} size="lg" className="text-2xl px-10 py-6">
                終わった！
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
