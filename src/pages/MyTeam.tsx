import { type TeamMember, useLoad } from "../api.ts";
import TeamCard from "../TeamCard.tsx";
import { ErrorText, Title } from "../ui.tsx";

export default function MyTeam() {
  const { data, error } = useLoad<TeamMember[]>("/team");
  return (
    <>
      <Title>Tim Saya</Title>
      <ErrorText>{error}</ErrorText>
      {data?.length === 0 && <p className="card">Belum ada Associate. Lead QA yang mengatur anggota tim kamu.</p>}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {data?.map((person) => (
          <TeamCard key={person.id} person={person} />
        ))}
      </div>
    </>
  );
}
