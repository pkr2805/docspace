import type { Editor } from "@tiptap/react";
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  Bold,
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
  MAX_INDENT_LEVEL,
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

function ListStylePreviewBox({
  markers,
  label,
  active,
  onSelect,
}: {
  markers: [string, string, string];
  label: string;
  active: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      className={cn(
        "flex flex-col items-center gap-1.5 rounded-lg border p-2 text-left transition-colors cursor-pointer",
        active
          ? "border-sage bg-sage-soft/75 ring-1 ring-sage"
          : "border-border bg-background/60 hover:border-sage/60 hover:bg-secondary/60"
      )}
    >
      <div className="w-full space-y-1 px-1 py-0.5">
        {markers.map((marker, idx) => (
          <div key={idx} className="flex items-center gap-1.5">
            <span className="w-4 text-right font-mono text-[10px] leading-none text-foreground/80 shrink-0">
              {marker}
            </span>
            <span
              className={cn(
                "h-[2px] rounded-full bg-foreground/25",
                idx === 0 ? "w-10" : idx === 1 ? "w-8" : "w-9"
              )}
            />
          </div>
        ))}
      </div>
      <span className="text-[11px] font-medium text-foreground/85 whitespace-nowrap leading-none">
        {label}
      </span>
    </button>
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
  const inAnyList = isBulletActive || isOrderedActive || isTaskActive;
  const activeBulletStyle =
    (editor.getAttributes("bulletList").listStyle as BulletListStyle | null) ?? "disc";
  const activeOrderedStyle =
    (editor.getAttributes("orderedList").listStyle as OrderedListStyle | null) ?? "decimal";

  const activeItemType = isTaskActive ? "taskItem" : "listItem";

  const currentBlockIndent = Number(
    (editor.isActive("heading")
      ? editor.getAttributes("heading").indent
      : editor.getAttributes("paragraph").indent) ?? 0
  );

  const canIndent =
    !disabled && (inAnyList ? editor.can().sinkListItem(activeItemType) : currentBlockIndent < MAX_INDENT_LEVEL);
  const canOutdent =
    !disabled && (inAnyList ? editor.can().liftListItem(activeItemType) : currentBlockIndent > 0);

  const adjustParagraphIndent = (delta: 1 | -1) => {
    const { state, dispatch } = editor.view;
    const { from, to } = state.selection;
    const tr = state.tr;
    let changed = false;
    state.doc.nodesBetween(from, to, (node, pos) => {
      if (node.type.name === "paragraph" || node.type.name === "heading") {
        const cur = Number(node.attrs.indent ?? 0);
        const next = Math.max(0, Math.min(MAX_INDENT_LEVEL, cur + delta));
        if (next !== cur) {
          tr.setNodeMarkup(pos, undefined, { ...node.attrs, indent: next });
          changed = true;
        }
      }
    });
    if (changed) {
      dispatch(tr);
      editor.view.focus();
    }
  };

  const handleIndent = () => {
    if (inAnyList) {
      editor.chain().focus().sinkListItem(activeItemType).run();
    } else {
      adjustParagraphIndent(1);
    }
  };

  const handleOutdent = () => {
    if (inAnyList) {
      editor.chain().focus().liftListItem(activeItemType).run();
    } else {
      adjustParagraphIndent(-1);
    }
  };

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

      {/* Text Alignment (Left / Center / Right / Justify) */}
      <ToolButton
        label="Align left (Ctrl+Shift+L)"
        active={
          !editor.isActive({ textAlign: "center" }) &&
          !editor.isActive({ textAlign: "right" }) &&
          !editor.isActive({ textAlign: "justify" })
        }
        disabled={disabled}
        onClick={() => editor.chain().focus().setTextAlign("left").run()}
      >
        <AlignLeft className="h-4 w-4" />
      </ToolButton>
      <ToolButton
        label="Align center (Ctrl+Shift+E)"
        active={editor.isActive({ textAlign: "center" })}
        disabled={disabled}
        onClick={() => editor.chain().focus().setTextAlign("center").run()}
      >
        <AlignCenter className="h-4 w-4" />
      </ToolButton>
      <ToolButton
        label="Align right (Ctrl+Shift+R)"
        active={editor.isActive({ textAlign: "right" })}
        disabled={disabled}
        onClick={() => editor.chain().focus().setTextAlign("right").run()}
      >
        <AlignRight className="h-4 w-4" />
      </ToolButton>
      <ToolButton
        label="Justify (Ctrl+Shift+J)"
        active={editor.isActive({ textAlign: "justify" })}
        disabled={disabled}
        onClick={() => editor.chain().focus().setTextAlign("justify").run()}
      >
        <AlignJustify className="h-4 w-4" />
      </ToolButton>

      <Separator orientation="vertical" className="mx-1 h-5" />

      {/* Bullet List Split Button + Visual Box Picker */}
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
          <DropdownMenuContent align="start" className="w-[276px] p-2.5">
            <DropdownMenuLabel className="px-0.5 pb-2 pt-0 text-[11px]">
              Bullet style
            </DropdownMenuLabel>
            <div className="grid grid-cols-3 gap-2">
              {BULLET_STYLE_OPTIONS.map((opt) => (
                <ListStylePreviewBox
                  key={opt.value}
                  markers={opt.markers}
                  label={opt.label}
                  active={isBulletActive && activeBulletStyle === opt.value}
                  onSelect={() => applyBulletStyle(opt.value)}
                />
              ))}
            </div>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {/* Numbered List Split Button + Visual Box Picker */}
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
          <DropdownMenuContent align="start" className="w-[288px] p-2.5">
            <DropdownMenuLabel className="px-0.5 pb-2 pt-0 text-[11px]">
              Numbering style
            </DropdownMenuLabel>
            <div className="grid grid-cols-3 gap-2">
              {ORDERED_STYLE_OPTIONS.map((opt) => (
                <ListStylePreviewBox
                  key={opt.value}
                  markers={opt.markers}
                  label={opt.label}
                  active={isOrderedActive && activeOrderedStyle === opt.value}
                  onSelect={() => applyOrderedStyle(opt.value)}
                />
              ))}
            </div>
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

      {/* Indent / Outdent (Works on BOTH lists AND paragraphs/sub-paragraphs!) */}
      <ToolButton
        label="Decrease indent (Shift+Tab)"
        disabled={!canOutdent}
        onClick={handleOutdent}
      >
        <IndentDecrease className="h-4 w-4" />
      </ToolButton>
      <ToolButton
        label="Increase indent (Tab)"
        disabled={!canIndent}
        onClick={handleIndent}
      >
        <IndentIncrease className="h-4 w-4" />
      </ToolButton>
    </div>
  );
}
