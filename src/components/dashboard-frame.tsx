import { Toaster } from "@/components/ui/sonner";

type Props = {
  children: React.ReactNode;
};

export default function DashboardFrame({ children }: Props) {
  return (
    <>
      <Toaster />
      {children}
    </>
  );
}
