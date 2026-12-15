export type Todo = {
  id: string;
  text: string;
  completed: boolean;
  isDaily: boolean;
  lastResetDate?: string;
  dueDate?: string;
  timerMinutes?: number;
  timerSeconds?: number;
  color?: "red" | "orange" | "yellow" | "green" | "blue" | "indigo" | "purple";
  completedCount: number;
  order: number;
};

export type SortType = "added" | "color" | "due" | "custom";

const colorOrder: ("red" | "orange" | "yellow" | "green" | "blue" | "indigo" | "purple")[] = [
  "red",
  "orange",
  "yellow",
  "green",
  "blue",
  "indigo",
  "purple",
];

export const formatTime = (s: number) => {
  const m = Math.floor(s / 60).toString().padStart(2, "0");
  const sec = (s % 60).toString().padStart(2, "0");
  return `${m}:${sec}`;
};

export const getDaysInMonth = (date: Date) => new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
export const getFirstDayOfMonth = (date: Date) => new Date(date.getFullYear(), date.getMonth(), 1).getDay();

export const formatJapaneseDate = (dateStr: string) => {
  const d = new Date(dateStr);
  return `${d.getMonth() + 1}月${d.getDate()}日`;
};

export const sortTodos = (todosList: Todo[], type: SortType) => {
  const list = [...todosList];
  if (type === "added") {
    return list.reverse();
  } else if (type === "color") {
    return list.sort((a, b) => {
      const aIndex = a.color ? colorOrder.indexOf(a.color) : -1;
      const bIndex = b.color ? colorOrder.indexOf(b.color) : -1;
      return aIndex - bIndex;
    });
  } else if (type === "due") {
    return list.sort((a, b) => {
      if (!a.dueDate) return 1;
      if (!b.dueDate) return -1;
      return new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime();
    });
  }
  return list.reverse(); // customは追加順逆
};


export function getDueDateColor(dueDateStr: string | undefined): string {
  if (!dueDateStr) return "text-gray-800";
  const due = new Date(dueDateStr);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  due.setHours(0, 0, 0, 0);
  const delta = Math.floor((due.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
  if (delta < 0) return "text-purple-600 font-bold";
  if (delta <= 3) return "text-red-600 font-bold";
  if (delta <= 7) return "text-orange-600 font-bold";
  return "text-gray-800";
}