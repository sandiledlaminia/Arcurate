// What a valid employee and pay item look like.
import { z } from "zod";

export const MAX_PAY_ITEMS = 30;

const shortText = (message: string) => z.string().trim().min(1, message).max(200, "Use 200 characters or fewer.");

// Stored in lower case, so the same address is never saved twice.
export const workEmailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(254, "Enter a valid work email.")
  .regex(/^[^\s@]+@[^\s@]+\.[^\s@]+$/, "Enter a valid work email.");

export const newEmployeeSchema = z.strictObject({
  fullName: shortText("Enter the employee's name."),
  email: workEmailSchema,
  idNumber: shortText("Enter an ID number."),
  jobTitle: shortText("Enter a job title."),
  startDate: z.iso.date("Enter a valid start date."),
  basicSalaryMinor: z.int("Enter a valid salary.").min(0, "Enter a valid salary."),
});

export const employeeChangesSchema = z
  .strictObject({
    email: workEmailSchema.optional(),
    status: z.enum(["active", "inactive"]).optional(),
  })
  .refine((changes) => changes.email !== undefined || changes.status !== undefined, "Nothing to change.");

export const newPayItemSchema = z.strictObject({
  name: shortText("Enter a name."),
  kind: z.enum(["earning", "deduction"]),
  taxable: z.boolean(),
  reducesTaxable: z.boolean().default(false),
  amountMinor: z.int("Enter an amount greater than zero.").min(1, "Enter an amount greater than zero."),
});

export type NewEmployee = z.infer<typeof newEmployeeSchema>;
export type EmployeeChanges = z.infer<typeof employeeChangesSchema>;
export type NewPayItem = z.infer<typeof newPayItemSchema>;
export type PayItem = NewPayItem & { id: string };

// An employee as the API returns them.
export type Employee = {
  id: string;
  fullName: string;
  email: string | null;
  idNumber: string;
  jobTitle: string;
  startDate: string;
  status: "active" | "inactive";
  basicSalaryMinor: number;
  currency: string;
  photoUrl: string | null;
  payItems: PayItem[];
};
