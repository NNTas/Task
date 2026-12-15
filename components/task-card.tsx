import { Clock3, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Card } from "@/components/ui/card";
import { getDueDateColor, type Todo } from "@/lib/todo-utils";

interface TaskCardProps {
  todo: Todo;
  isActive: boolean;
  onStart: (todo: Todo) => void;
  onToggle: (checked: boolean) => void;
  onDelete: (todo: Todo) => void;
  urgentTodoIds: string[];
  isSabotageMode: boolean;
  completeTodo: (todo: Todo) => void;
}

export default function TaskCard({
  todo,
  isActive,
  onStart,
  onToggle,
  onDelete,
  urgentTodoIds,
  isSabotageMode,
  completeTodo,
}: TaskCardProps) {
  const colorClasses = {
    red: "border-l-4 border-red-500",
    orange: "border-l-4 border-orange-500",
    yellow: "border-l-4 border-yellow-500",
    green: "border-l-4 border-green-500",
    blue: "border-l-4 border-blue-500",
    indigo: "border-l-4 border-indigo-500",
    purple: "border-l-4 border-purple-500",
  };

  const cardColorClass = todo.color ? colorClasses[todo.color] : "";

  const dueColorClass = getDueDateColor(todo.dueDate);

  const isUrgent = urgentTodoIds.includes(todo.id);

  return (
    <div className="relative">
      <Card
        className={`ds-task-card transition-colors ${isActive ? "ring-2 ring-teal-500" : ""} ${cardColorClass}`}
      >
        <div className="flex items-center gap-3 flex-wrap">
          {isUrgent && <span className="text-xl text-red-600 font-bold animate-pulse">！</span>}
          {todo.isDaily && (
            <Checkbox
              checked={todo.completed}
              onCheckedChange={(checked) => onToggle(checked === true)}
              disabled={isSabotageMode && !todo.completed && todo.timerMinutes !== undefined}
              className="h-5 w-5"
            />
          )}
          <div className="flex-1 min-w-[100px]">
            <span className={`text-base font-medium break-words ${todo.completed ? "line-through text-gray-500" : "text-gray-800 dark:text-white"}`}>
              {todo.text}
            </span>
            {todo.dueDate && <span className={`block text-xs mt-1 ${dueColorClass}`}>期限: {todo.dueDate}</span>}
            {todo.isDaily && todo.timerMinutes !== undefined && (
              <span className="flex items-center gap-1 text-xs mt-1 text-teal-700 dark:text-teal-300">
                <Clock3 size={13} /> {todo.timerMinutes || 0}分 {todo.timerSeconds || 0}秒
              </span>
            )}
          </div>
          {todo.isDaily && !todo.completed && (
            <Button size="lg" variant={isActive ? "secondary" : "default"} onClick={() => todo.timerMinutes !== undefined ? onStart(todo) : completeTodo(todo)} className="text-sm px-3 h-9">
              {todo.timerMinutes !== undefined ? (isActive ? "実行中" : "開始") : "完了"}
            </Button>
          )}
          <Button
            variant="ghost"
            size="icon"
            onClick={() => {
              if (isSabotageMode && todo.isDaily) {
                alert("サボり監視中です！デイリータスクは削除できません！");
                return;
              }
              onDelete(todo);
            }}
            className="ds-delete"
            aria-label={`${todo.text}を削除`}
            disabled={isSabotageMode && todo.isDaily}
          >
            <X size={17} />
          </Button>
        </div>
      </Card>
    </div>
  );
}
