import { z } from "zod";

export const questionTypes = {
  short_text: "Texto curto",
  long_text: "Texto longo",
  number: "Número",
  date: "Data",
  yes_no: "Sim/não",
  single: "Seleção única",
  multiple: "Seleção múltipla",
  checkbox: "Checkbox",
} as const;
export type QuestionType = keyof typeof questionTypes;
export const choiceTypes: QuestionType[] = ["single", "multiple"];

export const questionSchema = z.object({
  id: z.string().min(1).max(40),
  label: z.string().trim().min(1, "Escreva a pergunta").max(300),
  type: z.enum(Object.keys(questionTypes) as [QuestionType, ...QuestionType[]]),
  required: z.boolean(),
  options: z.array(z.string().trim().min(1).max(120)).max(50).default([]),
});
export type Question = z.infer<typeof questionSchema>;

export const templateSchema = z.object({
  id: z.uuid().optional(),
  tenant_id: z.uuid(),
  name: z.string().trim().min(2, "Informe o nome").max(160),
  description: z.string().trim().max(1000).default(""),
  specialty: z.string().trim().max(120).default(""),
  active: z.boolean(),
  questions: z
    .array(questionSchema)
    .min(1, "Adicione ao menos uma pergunta")
    .max(200)
    .refine((qs) => qs.every((q) => !choiceTypes.includes(q.type) || q.options.length >= 2), "Perguntas de seleção precisam de pelo menos duas opções"),
});

export type Answer = string | number | boolean | string[] | null;
/** Returns the labels of required questions left unanswered. */
export function missingAnswers(questions: Question[], answers: Record<string, Answer>) {
  return questions
    .filter((q) => {
      if (!q.required) return false;
      const v = answers[q.id];
      if (q.type === "checkbox") return v !== true;
      if (q.type === "yes_no") return typeof v !== "boolean";
      if (Array.isArray(v)) return v.length === 0;
      return v === undefined || v === null || String(v).trim() === "";
    })
    .map((q) => q.label);
}

export const answerValue = z.union([z.string().max(5000), z.number(), z.boolean(), z.array(z.string().max(200)).max(50), z.null()]);
export const responseSchema = z.object({
  tenant_id: z.uuid(),
  branch_id: z.uuid(),
  client_id: z.uuid(),
  template_id: z.uuid(),
  appointment_id: z.uuid().nullable(),
  previous_id: z.uuid().nullable(),
  answers: z.record(z.string(), answerValue),
});

export const entrySchema = z.object({
  id: z.uuid().optional(),
  tenant_id: z.uuid(),
  branch_id: z.uuid("Escolha a unidade"),
  client_id: z.uuid(),
  kind: z.enum(["session", "note"]),
  entry_date: z.iso.date("Informe a data"),
  professional_id: z.uuid().nullable(),
  session_number: z.coerce.number().int().positive().nullable(),
  description: z.string().trim().min(1, "Escreva o relato").max(20000),
  notes: z.string().trim().max(5000).default(""),
});

export const allowedFileTypes = ["image/jpeg", "image/png", "application/pdf"];
export const maxFileBytes = 15 * 1024 * 1024;
export function fileProblem(file: { type: string; size: number }) {
  if (!allowedFileTypes.includes(file.type)) return "Envie arquivos JPEG, JPG, PNG ou PDF.";
  if (file.size > maxFileBytes) return "O arquivo ultrapassa 15 MB.";
  if (file.size <= 0) return "O arquivo está vazio.";
  return null;
}
