import { ParticipantApp } from "./ParticipantApp";

export default async function ParticipantPage({ params }: PageProps<"/p/[token]">) {
  const { token } = await params;
  return <ParticipantApp token={token} />;
}
