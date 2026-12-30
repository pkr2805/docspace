import BulletList from "@tiptap/extension-bullet-list";
import OrderedList from "@tiptap/extension-ordered-list";

export type BulletListStyle = "disc" | "circle" | "square";
export type OrderedListStyle =
  | "decimal"
  | "lower-alpha"
  | "upper-alpha"
  | "lower-roman"
  | "upper-roman";

export const BULLET_STYLE_OPTIONS: { value: BulletListStyle; label: string; sample: string }[] = [
  { value: "disc", label: "Solid bullets", sample: "• • •" },
  { value: "circle", label: "Hollow circles", sample: "○ ○ ○" },
  { value: "square", label: "Squares", sample: "■ ■ ■" },
];

export const ORDERED_STYLE_OPTIONS: { value: OrderedListStyle; label: string; sample: string }[] = [
  { value: "decimal", label: "Numbers", sample: "1. 2. 3." },
  { value: "lower-alpha", label: "Lowercase letters", sample: "a. b. c." },
  { value: "upper-alpha", label: "Uppercase letters", sample: "A. B. C." },
  { value: "lower-roman", label: "Lowercase Roman", sample: "i. ii. iii." },
  { value: "upper-roman", label: "Uppercase Roman", sample: "I. II. III." },
];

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
