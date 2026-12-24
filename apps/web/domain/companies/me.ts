import type { Role } from "../permissions/permissions";

// The signed-in user, as GET /api/v1/me returns them.
export type Me = {
  uid: string;
  email: string;
  role: Role;
  company: {
    id: string;
    name: string;
    status: "setup" | "active";
    // Empty until the owner finishes setting up the company.
    countryCode: string | null;
    currency: string | null;
    timeZone: string | null;
    language: string | null;
    logoUrl: string | null;
    isTraining: boolean;
  };
  employee: { id: string; fullName: string; jobTitle: string } | null;
};
