import MemberHistory from "./MemberHistory";

type Props = { params: Promise<{ memberId: string }>; searchParams: Promise<{ saved?: string; returnTo?: string | string[] }> };

const Page: (props: Props) => ReturnType<typeof MemberHistory> = MemberHistory;
export default Page;
