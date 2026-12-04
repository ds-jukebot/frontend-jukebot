import { JamRoom } from "@/components/jam/jam-room";

type Props = {
  params: Promise<{
    guild_id: string;
  }>;
};

export default async function JamPage({ params }: Props) {
  const { guild_id } = await params;
  return <JamRoom guildId={guild_id} />;
}
