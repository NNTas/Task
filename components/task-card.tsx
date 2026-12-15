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
    red: "border-l-8 border-red-500",
    orange: "border-l-8 border-orange-500",
    yellow: "border-l-8 border-yellow-500",
    green: "border-l-8 border-green-500",
    blue: "border-l-8 border-blue-500",
    indigo: "border-l-8 border-indigo-500",
    purple: "border-l-8 border-purple-500",
  };

  const cardColorClass = todo.color ? colorClasses[todo.color] : "";

  const dueColorClass = getDueDateColor(todo.dueDate);

  const isUrgent = urgentTodoIds.includes(todo.id);

  return (
    <div className="relative">
      <Card
        className={`p-8 transition-all ${isActive ? "ring-4 ring-blue-500 shadow-2xl scale-105" : "shadow-lg hover:shadow-xl"} ${cardColorClass}`}
      >
        <div className="flex items-center gap-6 flex-wrap">
          {isUrgent && <span className="text-6xl text-red-600 font-bold animate-pulse">！</span>}
          {todo.isDaily && (
            <Checkbox
              checked={todo.completed}
              onCheckedChange={(checked) => onToggle(checked === true)}
              disabled={isSabotageMode && !todo.completed && todo.timerMinutes !== undefined}
              className="h-8 w-8"
            />
          )}
          <div className="flex-1">
            <span className={`text-2xl ${todo.completed ? "line-through text-gray-500" : "text-gray-800 dark:text-white"}`}>
              {todo.text}
            </span>
            {todo.dueDate && <span className={`block text-lg mt-2 ${dueColorClass}`}>期限: {todo.dueDate}</span>}
            {todo.isDaily && todo.timerMinutes !== undefined && (
              <span className="block text-lg text-green-600">
                タイマー: {todo.timerMinutes || 0}分 {todo.timerSeconds || 0}秒
              </span>
            )}
          </div>
          {todo.isDaily && !todo.completed && (
            <Button size="lg" variant={isActive ? "secondary" : "default"} onClick={() => todo.timerMinutes !== undefined ? onStart(todo) : completeTodo(todo)} className="text-xl px-8">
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
            className="text-2xl"
            disabled={isSabotageMode && todo.isDaily}
          >
            ×
          </Button>
        </div>
      </Card>
    </div>
  );
}
