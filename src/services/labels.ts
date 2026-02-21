import { prisma } from "../lib/prisma";
import { AppError } from "../middleware/errorHandler";
import type { CreateLabelInput } from "../schemas/labels";

const COLOR_CLASSES: Record<string, { bgClass: string; textClass: string }> = {
  red: { bgClass: "bg-red-500/15", textClass: "text-red-400" },
  indigo: { bgClass: "bg-indigo-500/15", textClass: "text-indigo-400" },
  pink: { bgClass: "bg-pink-500/15", textClass: "text-pink-400" },
  emerald: { bgClass: "bg-emerald-500/15", textClass: "text-emerald-400" },
  cyan: { bgClass: "bg-cyan-500/15", textClass: "text-cyan-400" },
  amber: { bgClass: "bg-amber-500/15", textClass: "text-amber-400" },
  slate: { bgClass: "bg-slate-500/15", textClass: "text-slate-400" },
};

function getColorClasses(color: string) {
  return COLOR_CLASSES[color] ?? { bgClass: "bg-slate-500/15", textClass: "text-slate-400" };
}

function formatLabel(l: { id: string; name: string; color: string; bgClass: string; textClass: string; isCustom: boolean }) {
  return {
    id: l.id,
    name: l.name,
    color: l.color,
    bgClass: l.bgClass || "",
    textClass: l.textClass || "",
    isCustom: l.isCustom,
  };
}

export async function list() {
  const labels = await prisma.label.findMany({ orderBy: { name: "asc" } });
  return labels.map(formatLabel);
}

export async function create(input: CreateLabelInput) {
  const classes = input.bgClass && input.textClass
    ? { bgClass: input.bgClass, textClass: input.textClass }
    : getColorClasses(input.color);

  const label = await prisma.label.create({
    data: {
      name: input.name,
      color: input.color,
      bgClass: classes.bgClass,
      textClass: classes.textClass,
      isCustom: true,
    },
  });

  return formatLabel(label);
}

export async function remove(labelId: string) {
  const label = await prisma.label.findUnique({ where: { id: labelId } });
  if (!label) throw new AppError(404, "Label not found");

  if (!label.isCustom) {
    throw new AppError(400, "Cannot delete preset labels");
  }

  await prisma.label.delete({ where: { id: labelId } });
}
