import { PlayList } from "@/components/PlayList";
import { TopIcons } from "@/components/TopIcons";
import { PageHeader, Screen } from "@/components/ui";

export default function PlayPage() {
  return (
    <Screen>
      <PageHeader title="Play" tab right={<TopIcons />} />
      <p style={{ margin: 0 }}>Games, speech practice and stories for your child. They are being built now.</p>
      <PlayList />
    </Screen>
  );
}
