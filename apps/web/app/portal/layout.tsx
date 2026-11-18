import EmployeePortalLayout from "@/components/EmployeePortalLayout";

export default function PortalLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return <EmployeePortalLayout>{children}</EmployeePortalLayout>;
}
