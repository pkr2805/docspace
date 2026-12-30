import { Extension } from "@tiptap/core";
import BulletList from "@tiptap/extension-bullet-list";
import OrderedList from "@tiptap/extension-ordered-list";

export type BulletListStyle = "disc" | "circle" | "square";
export type OrderedListStyle =
  | "decimal"
  | "lower-alpha"
  | "upper-alpha"
  | "lower-roman"
  | "upper-roman";

export const BULLET_STYLE_OPTIONS: {
  value: BulletListStyle;
  label: string;
  markers: [string, string, string];
}[] = [
  { value: "disc", label: "Solid", markers: ["•", "•", "•"] },
  { value: "circle", label: "Circle", markers: ["○", "○", "○"] },
  { value: "square", label: "Square", markers: ["■", "■", "■"] },
];

export const ORDERED_STYLE_OPTIONS: {
  value: OrderedListStyle;
  label: string;
  markers: [string, string, string];
}[] = [
  { value: "decimal", label: "1, 2, 3", markers: ["1.", "2.", "3."] },
  { value: "lower-alpha", label: "a, b, c", markers: ["a.", "b.", "c."] },
  { value: "upper-alpha", label: "A, B, C", markers: ["A.", "B.", "C."] },
  { value: "lower-roman", label: "i, ii, iii", markers: ["i.", "ii.", "iii."] },
  { value: "upper-roman", label: "I, II, III", markers: ["I.", "II.", "III."] },
];

export const MAX_INDENT_LEVEL = 6;

export const StyledBulletList = BulletList.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      listStyle: {
        default: null,
        parseHTML: (element) => element.getAttribute("data-list-style"),
        renderHTML: (attributes) => {
          if (!attributes.listStyle) return {};
          return {
            "data-list-style": attributes.listStyle,
            style: `list-style-type: ${attributes.listStyle};`,
          };
        },
      },
    };
  },
});

export const StyledOrderedList = OrderedList.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      listStyle: {
        default: null,
        parseHTML: (element) => element.getAttribute("data-list-style"),
        renderHTML: (attributes) => {
          if (!attributes.listStyle) return {};
          return {
            "data-list-style": attributes.listStyle,
            style: `list-style-type: ${attributes.listStyle};`,
          };
        },
      },
    };
  },
});

/**
 * Adds Google-Docs-style indentation (`margin-left`) to paragraphs and headings
 * so users can create indented sub-paragraphs (e.g. para -> sub-para) with Tab/Shift+Tab
 * or the toolbar Indent/Outdent buttons.
 */
export const ParagraphIndent = Extension.create({
  name: "paragraphIndent",

  addGlobalAttributes() {
    return [
      {
        types: ["paragraph", "heading"],
        attributes: {
          indent: {
            default: 0,
            parseHTML: (element) => {
              const raw = Number(element.getAttribute("data-indent") ?? "0");
              if (!Number.isFinite(raw) || raw < 0) return 0;
              return Math.min(MAX_INDENT_LEVEL, Math.floor(raw));
            },
            renderHTML: (attributes) => {
              const level = Number(attributes.indent ?? 0);
              if (!level || level <= 0) return {};
              return {
                "data-indent": String(level),
                style: `margin-left: ${level * 2}rem;`,
              };
            },
          },
        },
      },
    ];
  },

  addKeyboardShortcuts() {
    return {
      Tab: () => {
        if (this.editor.isActive("listItem") || this.editor.isActive("taskItem")) {
          return false; // Let Tiptap list indentation handle nested list items
        }
        const { state, dispatch } = this.editor.view;
        const { from, to } = state.selection;
        let changed = false;
        const tr = state.tr;
        state.doc.nodesBetween(from, to, (node, pos) => {
          if (node.type.name === "paragraph" || node.type.name === "heading") {
            const current = Number(node.attrs.indent ?? 0);
            if (current < MAX_INDENT_LEVEL) {
              tr.setNodeMarkup(pos, undefined, { ...node.attrs, indent: current + 1 });
              changed = true;
            }
          }
        });
        if (changed) {
          dispatch(tr);
          return true;
        }
        return false;
      },
      "Shift-Tab": () => {
        if (this.editor.isActive("listItem") || this.editor.isActive("taskItem")) {
          return false;
        }
        const { state, dispatch } = this.editor.view;
        const { from, to } = state.selection;
        let changed = false;
        const tr = state.tr;
        state.doc.nodesBetween(from, to, (node, pos) => {
          if (node.type.name === "paragraph" || node.type.name === "heading") {
            const current = Number(node.attrs.indent ?? 0);
            if (current > 0) {
              tr.setNodeMarkup(pos, undefined, { ...node.attrs, indent: current - 1 });
              changed = true;
            }
          }
        });
        if (changed) {
          dispatch(tr);
          return true;
        }
        return false;
      },
    };
  },
});
