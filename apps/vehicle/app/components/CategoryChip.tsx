import type { ServiceCategory } from "@/lib/api";
import { categoryMeta } from "@/lib/format";

export default function CategoryChip({
  category,
  label,
  size = "sm",
}: {
  category: ServiceCategory;
  label?: string;
  size?: "xs" | "sm";
}) {
  const meta = categoryMeta(category);
  return (
    <span
      className={`inline-flex max-w-full items-center gap-1.5 rounded-full border font-medium ${meta.chip} ${
        size === "xs" ? "px-2 py-0.5 text-xs" : "px-3 py-1 text-sm"
      }`}
    >
      <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${meta.dot}`} />
      <span className="truncate">{label ?? meta.label}</span>
    </span>
  );
}
