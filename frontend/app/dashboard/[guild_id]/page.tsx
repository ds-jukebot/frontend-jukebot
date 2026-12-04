import { redirect } from "next/navigation";

type Props = {
  params: Promise<{
    guild_id: string;
  }>;
};

export default async function LegacyDashboardGuildRedirect({ params }: Props) {
  const { guild_id } = await params;
  redirect(`/jam/${guild_id}`);
}
