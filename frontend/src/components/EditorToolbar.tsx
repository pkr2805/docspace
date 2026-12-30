import type { Editor } from "@tiptap/react";
import {
  Bold,
  Check,
  ChevronDown,
  IndentDecrease,
  IndentIncrease,
  Italic,
  List,
  ListChecks,
  ListOrdered,
  Redo2,
  Underline,
  Undo2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  BULLET_STYLE_OPTIONS,
  ORDERED_STYLE_OPTIONS,
  type BulletListStyle,
  type OrderedListStyle,
} from "@/lib/list-extensions";
import { cn } from "@/lib/utils";

interface EditorToolbarProps {
  editor: Editor | null;
  disabled?: boolean;
}

function ToolButton({
  active,
  disabled,
  label,
  onClick,
  children,
}: {
  active?: boolean;
  disabled?: boolean;
  label: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          disabled={disabled}
          onMouseDown={(e) => {
            e.preventDefault();
            onClick();
          }}
          aria-label={label}
          aria-pressed={Boolean(active)}
          className={cn(
            "h-8 w-8 rounded-md text-foreground/80",
            active && "bg-sage-soft text-sage-deep hover:bg-sage-soft"
          )}
        >
          {children}
        </Button>
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}

export function EditorToolbar({ editor, disabled = false }: EditorToolbarProps) {
  if (!editor) return null;

  const currentHeading = editor.isActive("heading", { level: 1 })
    ? "h1"
    : editor.isActive("heading", { level: 2 })
      ? "h2"
      : editor.isActive("heading", { level: 3 })
        ? "h3"
        : "p";

  const handleHeadingChange = (value: string) => {
    if (value === "p") {
      editor.chain().focus().setParagraph().run();
    } else {
      const level = Number(value.slice(1)) as 1 | 2 | 3;
      editor.chain().focus().toggleHeading({ level }).run();
    }
  };

  const isBulletActive = editor.isActive("bulletList");
  const isOrderedActive = editor.isActive("orderedList");
  const isTaskActive = editor.isActive("taskList");
  const activeBulletStyle = (editor.getAttributes("bulletList").listStyle as BulletListStyle | null) ?? "disc";
  const activeOrderedStyle = (editor.getAttributes("orderedList").listStyle as OrderedListStyle | null) ?? "decimal";

  const activeItemType = isTaskActive ? "taskItem" : "listItem";
  const canIndent = !disabled && editor.can().sinkListItem(activeItemType);
  const canOutdent = !disabled && editor.can().liftListItem(activeItemType);

  const applyBulletStyle = (style: BulletListStyle) => {
    if (isBulletActive) {
      editor.chain().focus().updateAttributes("bulletList", { listStyle: style }).run();
    } else {
      editor
        .chain()
        .focus()
        .toggleBulletList()
        .updateAttributes("bulletList", { listStyle: style })
        .run();
    }
  };

  const applyOrderedStyle = (style: OrderedListStyle) => {
    if (isOrderedActive) {
      editor.chain().focus().updateAttributes("orderedList", { listStyle: style }).run();
    } else {
      editor
        .chain()
        .focus()
        .toggleOrderedList()
        .updateAttributes("orderedList", { listStyle: style })
        .run();
    }
  };

  return (
    <div
      className={cn(
        "flex flex-wrap items-center gap-1 rounded-xl border border-border bg-card/95 backdrop-blur-sm px-2.5 py-1.5 transition-shadow",
        disabled && "opacity-55 pointer-events-none select-none"
      )}
      aria-disabled={disabled}
    >
      <ToolButton
        label="Undo (Ctrl+Z)"
        disabled={disabled || !editor.can().undo()}
        onClick={() => editor.chain().focus().undo().run()}
      >
        <Undo2 className="h-4 w-4" />
      </ToolButton>
      <ToolButton
        label="Redo (Ctrl+Y)"
        disabled={disabled || !editor.can().redo()}
        onClick={() => editor.chain().focus().redo().run()}
      >
        <Redo2 className="h-4 w-4" />
      </ToolButton>

      <Separator orientation="vertical" className="mx-1 h-5" />

      <Select value={currentHeading} onValueChange={handleHeadingChange} disabled={disabled}>
        <SelectTrigger className="h-8 w-[124px] border-transparent bg-transparent hover:bg-secondary text-xs font-medium shadow-none focus:ring-1">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="p">Normal text</SelectItem>
          <SelectItem value="h1">Heading 1</SelectItem>
          <SelectItem value="h2">Heading 2</SelectItem>
          <SelectItem value="h3">Heading 3</SelectItem>
        </SelectContent>
      </Select>

      <Separator orientation="vertical" className="mx-1 h-5" />

      <ToolButton
        label="Bold (Ctrl+B)"
        active={editor.isActive("bold")}
        disabled={disabled}
        onClick={() => editor.chain().focus().toggleBold().run()}
      >
        <Bold className="h-4 w-4" />
      </ToolButton>
      <ToolButton
        label="Italic (Ctrl+I)"
        active={editor.isActive("italic")}
        disabled={disabled}
        onClick={() => editor.chain().focus().toggleItalic().run()}
      >
        <Italic className="h-4 w-4" />
      </ToolButton>
      <ToolButton
        label="Underline (Ctrl+U)"
        active={editor.isActive("underline")}
        disabled={disabled}
        onClick={() => editor.chain().focus().toggleUnderline().run()}
      >
        <Underline className="h-4 w-4" />
      </ToolButton>

      <Separator orientation="vertical" className="mx-1 h-5" />

      {/* Bullet List Split Button (Toggle + Style Picker) */}
      <div className="inline-flex items-center">
        <ToolButton
          label="Bullet list (Ctrl+Shift+8)"
          active={isBulletActive}
          disabled={disabled}
          onClick={() => editor.chain().focus().toggleBulletList().run()}
        >
          <List className="h-4 w-4" />
        </ToolButton>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              disabled={disabled}
              aria-label="Bullet list style"
              className={cn(
                "h-8 w-4 rounded-sm text-muted-foreground hover:text-foreground",
                isBulletActive && "bg-sage-soft/70 text-sage-deep"
              )}
            >
              <ChevronDown className="h-3 w-3" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-48">
            <DropdownMenuLabel className="text-[11px]">Bullet style</DropdownMenuLabel>
            {BULLET_STYLE_OPTIONS.map((opt) => (
              <DropdownMenuItem
                key={opt.value}
                onSelect={() => applyBulletStyle(opt.value)}
                className="flex items-center justify-between gap-2 text-xs"
              >
                <span className="flex items-center gap-2">
                  <span className="w-10 font-mono text-[11px] text-muted-foreground">
                    {opt.sample}
                  </span>
                  <span>{opt.label}</span>
                </span>
                {isBulletActive && activeBulletStyle === opt.value && (
                  <Check className="h-3.5 w-3.5 text-sage" />
                )}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {/* Numbered List Split Button (Toggle + Style Picker) */}
      <div className="inline-flex items-center">
        <ToolButton
          label="Numbered list (Ctrl+Shift+7)"
          active={isOrderedActive}
          disabled={disabled}
          onClick={() => editor.chain().focus().toggleOrderedList().run()}
        >
          <ListOrdered className="h-4 w-4" />
        </ToolButton>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              disabled={disabled}
              aria-label="Numbered list style"
              className={cn(
                "h-8 w-4 rounded-sm text-muted-foreground hover:text-foreground",
                isOrderedActive && "bg-sage-soft/70 text-sage-deep"
              )}
            >
              <ChevronDown className="h-3 w-3" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-52">
            <DropdownMenuLabel className="text-[11px]">Numbering style</DropdownMenuLabel>
            {ORDERED_STYLE_OPTIONS.map((opt) => (
              <DropdownMenuItem
                key={opt.value}
                onSelect={() => applyOrderedStyle(opt.value)}
                className="flex items-center justify-between gap-2 text-xs"
              >
                <span className="flex items-center gap-2">
                  <span className="w-11 font-mono text-[11px] text-muted-foreground">
                    {opt.sample}
                  </span>
                  <span>{opt.label}</span>
                </span>
                {isOrderedActive && activeOrderedStyle === opt.value && (
                  <Check className="h-3.5 w-3.5 text-sage" />
                )}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {/* Checklist / Task List */}
      <ToolButton
        label="Checklist"
        active={isTaskActive}
        disabled={disabled}
        onClick={() => editor.chain().focus().toggleTaskList().run()}
      >
        <ListChecks className="h-4 w-4" />
      </ToolButton>

      <Separator orientation="vertical" className="mx-1 h-5" />

      {/* Nest / Outdent List Items */}
      <ToolButton
        label="Decrease indent (Shift+Tab)"
        disabled={!canOutdent}
        onClick={() => editor.chain().focus().liftListItem(activeItemType).run()}
      >
        <IndentDecrease className="h-4 w-4" />
      </ToolButton>
      <ToolButton
        label="Increase indent (Tab)"
        disabled={!canIndent}
        onClick={() => editor.chain().focus().sinkListItem(activeItemType).run()}
      >
        <IndentIncrease className="h-4 w-4" />
      </ToolButton>
    </div>
  );
}
