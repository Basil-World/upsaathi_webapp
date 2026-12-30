import { MOVES } from "@/data/moves";
import MoveDetail from "./MoveDetail";

// The phone app has no server, so every move's page is made during the build
export const generateStaticParams = () => MOVES.map((m) => ({ id: m.id }));

export default function MoveDetailPage() {
  return <MoveDetail />;
}
